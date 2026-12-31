// ULTRON Discord bot - hosted on Railway
// Token comes ONLY from the DISCORD_TOKEN environment variable.
// Never put a token in this file.

const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActivityType,
  Partials,
} = require('discord.js');
const { joinVoiceChannel, getVoiceConnection, VoiceConnectionStatus, entersState } = require('@discordjs/voice');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('Missing DISCORD_TOKEN environment variable. Set it in Railway Variables.');
  process.exit(1);
}

// Full active DM reply ONLY for these two accounts. Everyone else is ignored.
const ALLOWED_DM_IDS = new Set([
  '1426988198692913363', // Rafi
  '1462853359714308340', // Madara_1ea
]);

const HAVENCRAFT_GUILD_ID = '1447293915165233263';
const VOICE_LOUNGE_ID = '1447293917333819480';

const client = new Client({
  partials: [Partials.Channel],
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

// Slash commands
const commands = [
  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check if ULTRON is online'),
  new SlashCommandBuilder()
    .setName('demo')
    .setDescription('Show an embed message with buttons'),
  new SlashCommandBuilder()
    .setName('joinvc')
    .setDescription('ULTRON joins your voice channel (muted)')
    .setDMPermission(false),
  new SlashCommandBuilder()
    .setName('leavevc')
    .setDescription('ULTRON leaves the voice channel')
    .setDMPermission(false),
].map((c) => c.toJSON());

// Rich presence: Playing HavenCraft (type 0), never Watching.
// Large image uses the "havencraft" art asset uploaded in the
// Discord Developer Portal (Rich Presence > Art Assets).
// Sent raw on every shard because discord.js setPresence strips
// details/state/assets. Re-asserted on ready/resume and every
// minute so a reconnect can never leave an old presence behind.
function setUltronPresence() {
  if (!client.user) return;
  const payload = {
    op: 3,
    d: {
      since: null,
      activities: [
        {
          name: 'HavenCraft',
          type: 0, // Playing
          details: 'HavenCraft Season 7',
          state: 'mc.hvnbd.net',
          application_id: client.user.id,
          assets: {
            large_image: 'havencraft',
            large_text: 'HavenCraft',
          },
        },
      ],
      status: 'online',
      afk: false,
    },
  };
  let sent = false;
  try {
    for (const shard of client.ws.shards.values()) {
      shard.send(payload);
      sent = true;
    }
  } catch (err) {
    console.error('Raw presence send failed:', err.message);
  }
  if (!sent) {
    client.user.setPresence({
      status: 'online',
      activities: [{ name: 'HavenCraft', type: ActivityType.Playing }],
    });
  }
  console.log('Presence set: Playing HavenCraft');
}

client.on('shardResume', () => setUltronPresence());
client.on('shardReady', () => setUltronPresence());
setInterval(setUltronPresence, 60 * 1000);

client.once('ready', async () => {
  console.log(`ULTRON online as ${client.user.tag}`);
  setUltronPresence();

  // Register slash commands in every server the bot is in (instant),
  // instead of global registration which can take up to an hour.
  try {
    const rest = new REST({ version: '10' }).setToken(token);
    for (const guild of client.guilds.cache.values()) {
      await rest.put(
        Routes.applicationGuildCommands(client.user.id, guild.id),
        { body: commands }
      );
      console.log(`Slash commands registered in: ${guild.name} (${guild.id})`);
    }
  } catch (err) {
    console.error('Slash command registration failed:', err.message);
  }
});

// Pending confirmations: messageId -> { action, userId, expiresAt }
// Only the allowed DM user who asked can confirm; everyone else ignored.
const pendingConfirms = new Map();
const CONFIRM_TTL_MS = 5 * 60 * 1000;

async function askConfirm(message, action, prompt) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`confirm:${action}`)
      .setLabel('Confirm')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`cancel:${action}`)
      .setLabel('Cancel')
      .setStyle(ButtonStyle.Danger)
  );
  const sent = await message.reply({ content: prompt, components: [row] });
  pendingConfirms.set(sent.id, {
    action,
    userId: message.author.id,
    expiresAt: Date.now() + CONFIRM_TTL_MS,
  });
  return sent;
}

// DM reply: full active ONLY in DM with Rafi / Madara_1ea.
// Guild messages and every other user are ignored (log only, no reply).
// Brain replies come from Muse later; this body acknowledges + handles
// simple commands so nothing goes unanswered.
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  const where = message.guild ? `#${message.channel.name}` : 'DM';
  console.log(`[${where}] ${message.author.tag}: ${message.content}`);

  if (message.guild) return; // never auto-reply in servers
  if (!ALLOWED_DM_IDS.has(message.author.id)) return; // ignore everyone else

  const text = (message.content || '').trim();
  const lower = text.toLowerCase();

  try {
    if (lower === 'ping') {
      await message.reply(`Pong. Latency: ${client.ws.ping}ms. I am online.`);
    } else if (lower === 'help' || lower === 'commands') {
      await message.reply(
        'Commands:\n' +
        '`op` - request in-game OP\n' +
        '`ping` - check I am online\n' +
        '`help` - this list\n' +
        'Anything else: tell me, I will handle it.'
      );
    } else if (/^op\b/.test(lower)) {
      await askConfirm(
        message,
        'op',
        'Give in-game OP? Tap Confirm and join the game, I will give OP shortly.'
      );
    } else if (text.length === 0) {
      await message.reply('Received. Tell me what you need.');
    } else {
      await message.reply('Received. I am on it, Rafi.');
    }
  } catch (err) {
    console.error('DM reply error:', err.message);
  }
});

// Slash command + button handling
client.on('interactionCreate', async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'ping') {
        await interaction.reply(`Pong! Latency: ${client.ws.ping}ms`);
      }

      if (interaction.commandName === 'joinvc') {
        if (!interaction.guild) {
          await interaction.reply({ content: 'Use this in a server, not DM.', ephemeral: true });
          return;
        }
        let channel = interaction.member && interaction.member.voice ? interaction.member.voice.channel : null;
        if (!channel && interaction.guild.id === HAVENCRAFT_GUILD_ID) {
          channel = interaction.guild.channels.cache.get(VOICE_LOUNGE_ID) || null;
        }
        if (!channel) {
          await interaction.reply({ content: 'Join a voice channel first, then use /joinvc.', ephemeral: true });
          return;
        }
        try {
          const connection = joinVoiceChannel({
            channelId: channel.id,
            guildId: interaction.guild.id,
            adapterCreator: interaction.guild.voiceAdapterCreator,
            selfMute: true,
            selfDeaf: true,
          });
          await entersState(connection, VoiceConnectionStatus.Ready, 15000);
          await interaction.reply(`Joined **${channel.name}**. I am muted, listening.`);
          console.log(`Joined voice channel ${channel.name} (${channel.id}) in ${interaction.guild.name}`);
        } catch (err) {
          console.error('Voice join failed:', err.message);
          await interaction.reply({ content: 'Could not join the voice channel. Check my Connect permission.', ephemeral: true });
        }
        return;
      }

      if (interaction.commandName === 'leavevc') {
        if (!interaction.guild) {
          await interaction.reply({ content: 'Use this in a server, not DM.', ephemeral: true });
          return;
        }
        const connection = getVoiceConnection(interaction.guild.id);
        if (!connection) {
          await interaction.reply({ content: 'I am not in a voice channel.', ephemeral: true });
          return;
        }
        connection.destroy();
        await interaction.reply('Left the voice channel.');
        console.log(`Left voice channel in ${interaction.guild.name}`);
        return;
      }

      if (interaction.commandName === 'demo') {
        const embed = new EmbedBuilder()
          .setColor(0x8b0000)
          .setTitle('ULTRON')
          .setDescription('I am online. The body is here, the brain is watching.')
          .setFooter({ text: 'HavenCraft' })
          .setTimestamp();

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('demo_hello')
            .setLabel('Say hello')
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId('demo_status')
            .setLabel('Status')
            .setStyle(ButtonStyle.Secondary)
        );

        await interaction.reply({ embeds: [embed], components: [row] });
      }
    }

    if (interaction.isButton()) {
      // DM Confirm / Cancel buttons: allowed users only, others ignored.
      if (/^(confirm|cancel):/.test(interaction.customId)) {
        if (!ALLOWED_DM_IDS.has(interaction.user.id)) return;
        const [kind, action] = interaction.customId.split(':');
        const pending = pendingConfirms.get(interaction.message.id);
        if (!pending || pending.action !== action || pending.userId !== interaction.user.id) {
          await interaction.reply({ content: 'This confirmation is not for you or has expired.', ephemeral: true });
          return;
        }
        pendingConfirms.delete(interaction.message.id);
        if (Date.now() > pending.expiresAt) {
          await interaction.update({ content: 'Confirmation expired. Ask again.', components: [] });
          return;
        }
        if (kind === 'cancel') {
          await interaction.update({ content: 'Cancelled. Nothing was done.', components: [] });
          return;
        }
        // Confirmed: acknowledge here; brain executes the action.
        if (action === 'op') {
          await interaction.update({
            content: 'Confirmed. OP request accepted. Join the game, I will give OP shortly. If it does not come, message me again.',
            components: [],
          });
        } else {
          await interaction.update({ content: `Confirmed: ${action}. I am on it.`, components: [] });
        }
        return;
      }
      if (interaction.customId === 'demo_hello') {
        await interaction.reply({ content: `Hello, ${interaction.user.username}.`, ephemeral: true });
      }
      if (interaction.customId === 'demo_status') {
        await interaction.reply({ content: `Online. Ping: ${client.ws.ping}ms`, ephemeral: true });
      }
    }
  } catch (err) {
    console.error('Interaction error:', err.message);
  }
});

client.on('error', (err) => console.error('Client error:', err.message));

process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err && err.message ? err.message : err);
});

client.login(token);
