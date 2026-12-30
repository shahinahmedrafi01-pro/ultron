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
} = require('discord.js');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('Missing DISCORD_TOKEN environment variable. Set it in Railway Variables.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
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
].map((c) => c.toJSON());

client.once('ready', async () => {
  console.log(`ULTRON online as ${client.user.tag}`);

  // Rich presence: Playing HavenCraft
  // Large image uses the "havencraft" art asset uploaded in the
  // Discord Developer Portal (Rich Presence > Art Assets).
  try {
    client.ws.broadcast({
      op: 3,
      d: {
        since: null,
        activities: [
          {
            name: 'HavenCraft',
            type: ActivityType.Playing,
            details: 'Season 7 is LIVE',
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
    });
  } catch (err) {
    console.error('Rich presence failed, using simple presence:', err.message);
    client.user.setPresence({
      status: 'online',
      activities: [{ name: 'HavenCraft', type: ActivityType.Playing }],
    });
  }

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

// Message listener: log messages (brain stays in Muse, body only reports)
client.on('messageCreate', (message) => {
  if (message.author.bot) return;
  const where = message.guild ? `#${message.channel.name}` : 'DM';
  console.log(`[${where}] ${message.author.tag}: ${message.content}`);
});

// Slash command + button handling
client.on('interactionCreate', async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'ping') {
        await interaction.reply(`Pong! Latency: ${client.ws.ping}ms`);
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
