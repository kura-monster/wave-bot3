
require('dotenv').config();

const http = require('http');

const {
    Client,
    GatewayIntentBits,
    REST,
    Routes,
    SlashCommandBuilder,
    ApplicationIntegrationType,
    InteractionContextType,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const PORT = process.env.PORT || 3000;

// ヘルスチェック用サーバー
http.createServer((req, res) => {
    res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8'
    });

    res.end('Bot is alive!');
}).listen(PORT, () => {
    console.log(`起動完了 (Port: ${PORT})`);
});

// Bot設定
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages
    ]
});

// 送信するメッセージ
const TARGET_MESSAGE = ` @everyone
# LIKE BY KURA ("random")
# || https://dc.k-r.lol
# || https://discord.gg/9t3UMNANJN
https://tenor.com/btpFb.gif https://tenor.com/bSjsL.gif`;

// スラッシュコマンド
const commands = [
    new SlashCommandBuilder()
        .setName('wave2')
        .setDescription('送信パネルを表示します')
        .setIntegrationTypes([
            ApplicationIntegrationType.GuildInstall,
            ApplicationIntegrationType.UserInstall
        ])
        .setContexts([
            InteractionContextType.Guild,
            InteractionContextType.BotDM,
            InteractionContextType.PrivateChannel
        ])
].map(command => command.toJSON());

// Bot起動時
client.once('ready', async () => {
    console.log(`成功: ${client.user.tag}`);

    const rest = new REST({ version: '10' })
        .setToken(process.env.DISCORD_BOT_TOKEN);

    try {
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands }
        );

        console.log('スラッシュコマンド (/wave2) を同期しました。');
    } catch (error) {
        console.error('コマンド同期エラー:', error);
    }
});

// コマンドとボタンの処理
client.on('interactionCreate', async interaction => {
    try {
        // /wave2 を実行
        if (
            interaction.isChatInputCommand() &&
            interaction.commandName === 'wave2'
        ) {
            const button = new ButtonBuilder()
                .setCustomId('btn_start_wave')
                .setLabel('send')
                .setStyle(ButtonStyle.Primary);

            const row = new ActionRowBuilder()
                .addComponents(button);

            await interaction.reply({
                content: '`Let's go trolling!`"',
                components: [row],
                flags: 64
            });

            return;
        }

        // ボタンを押したとき
        if (
            interaction.isButton() &&
            interaction.customId === 'btn_start_wave'
        ) {
            await interaction.reply({
                content: '送信！ｗ',
                flags: 64
            });

            // 通常のメッセージを1件送信
            if (interaction.inGuild()) {
                await interaction.channel.send({
                    content: TARGET_MESSAGE
                });
            } else {
                await interaction.followUp({
                    content: TARGET_MESSAGE,
                    flags: 64
                });
            }
        }
    } catch (error) {
        console.error('処理エラー:', error);

        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({
                content: '処理中にエラーが発生しました。',
                flags: 64
            }).catch(() => {});
        }
    }
});

// トークン確認
if (!process.env.DISCORD_BOT_TOKEN) {
    console.error('DISCORD_BOT_TOKEN が設定されていません。');
} else {
    client.login(process.env.DISCORD_BOT_TOKEN);
}
