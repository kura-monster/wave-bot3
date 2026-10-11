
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
    MessageFlags,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const PORT = process.env.PORT || 3000;

// Render用ヘルスチェックサーバー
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
        GatewayIntentBits.Guilds
    ]
});

// 送信するメッセージ
const TARGET_MESSAGE = `@everyone
# RAID BY KURA ("random")
# || https://dc.k-r.lol
# || https://discord.gg/9t3UMNANJN
https://tenor.com/btpFb.gif https://tenor.com/bSjsL.gif`;

// スラッシュコマンド
const commands = [
    new SlashCommandBuilder()
        .setName('wave2')
        .setDescription('送信パネルを表示します')
        .setIntegrationTypes([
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
    console.log(`ログイン成功: ${client.user.tag}`);

    const rest = new REST({ version: '10' })
        .setToken(process.env.DISCORD_BOT_TOKEN);

    try {
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands }
        );

        console.log('/wave2 を同期しました');
    } catch (error) {
        console.error('コマンド同期エラー:', error);
    }
});

// コマンド・ボタン処理
client.on('interactionCreate', async interaction => {
    try {
        // /wave2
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
                content: "Let's go trolling!",
                components: [row],
                flags: MessageFlags.Ephemeral
            });

            return;
        }

        // 送信ボタン
        if (
            interaction.isButton() &&
            interaction.customId === 'btn_start_wave'
        ) {
            await interaction.deferReply({
                flags: MessageFlags.Ephemeral
            });

            // ユーザーインストールでは、利用コンテキストにより
            // 通常のチャンネル送信ができない場合がある
            const channel = interaction.channel;

            if (
                !interaction.inGuild() ||
                !channel ||
                !channel.isTextBased() ||
                typeof channel.send !== 'function'
            ) {
                await interaction.editReply(
                    'このコンテキストでは通常のチャンネル送信ができません。サーバー内の利用可能なチャンネルで試してください。'
                );
                return;
            }

            try {
                await channel.send({
                    content: TARGET_MESSAGE,
                    allowedMentions: {
                        parse: ['everyone']
                    }
                });

                await interaction.editReply(
                    'メッセージを送信しました！'
                );
            } catch (error) {
                console.error('チャンネル送信エラー:', error);

                await interaction.editReply(
                    '送信できませんでした。Botの権限、チャンネルへのアクセス、アプリのインストール設定を確認してください。'
                );
            }

            return;
        }
    } catch (error) {
        console.error('Interaction処理エラー:', error);

        const message = '処理中にエラーが発生しました。Renderのログを確認してください。';

        if (interaction.deferred) {
            await interaction.editReply(message).catch(() => {});
        } else if (interaction.replied) {
            await interaction.followUp({
                content: message,
                flags: MessageFlags.Ephemeral
            }).catch(() => {});
        } else {
            await interaction.reply({
                content: message,
                flags: MessageFlags.Ephemeral
            }).catch(() => {});
        }
    }
});

// トークン確認・起動
if (!process.env.DISCORD_BOT_TOKEN) {
    console.error('DISCORD_BOT_TOKEN が設定されていません。');
    process.exit(1);
}

client.login(process.env.DISCORD_BOT_TOKEN);
