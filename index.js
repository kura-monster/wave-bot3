require('dotenv').config();

const http = require('http');

const {
    Client,
    Events,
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

const TOKEN = process.env.DISCORD_BOT_TOKEN;
const PORT = Number(process.env.PORT) || 3000;

if (!TOKEN) {
    console.error(
        '[ERROR] DISCORD_BOT_TOKEN が設定されていません。環境変数を確認してください。'
    );
    process.exit(1);
}

console.log('[INFO] DISCORD_BOT_TOKEN の読み込みを確認しました（文字数: ' + TOKEN.length + '）');

const server = http.createServer((req, res) => {
    res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8'
    });

    res.end('Bot is alive!');
});

server.on('error', error => {
    console.error('[HTTP ERROR]', error);
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`[HTTP] ヘルスチェックサーバー起動完了 (Port: ${PORT})`);
});

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

console.log(
    `[INFO] discord.js バージョン: ${require('discord.js').version}`
);

client.on('debug', info => {
    console.log(`[DISCORD DEBUG] ${info}`);
});

client.on('warn', warning => {
    console.warn(`[DISCORD WARN] ${warning}`);
});

client.on('error', error => {
    console.error(`[DISCORD ERROR]`, error);
});

client.on('shardError', (error, shardId) => {
    console.error(`[SHARD ERROR] Shard ${shardId}:`, error);
});

client.on('shardDisconnect', (event, shardId) => {
    console.warn(`[SHARD DISCONNECT] Shard ${shardId} が切断されました:`, event);
});

client.on('shardReconnecting', shardId => {
    console.log(`[SHARD RECONNECTING] Shard ${shardId} 再接続中...`);
});

client.on('shardResume', (shardId, replayedEvents) => {
    console.log(`[SHARD RESUME] Shard ${shardId} 復帰成功 (リプレイされたイベント数: ${replayedEvents})`);
});

function generateRandomString(length = 6) {
    const chars =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

    let result = '';

    for (let i = 0; i < length; i++) {
        result += chars.charAt(
            Math.floor(Math.random() * chars.length)
        );
    }

    return result;
}

function getTargetMessage() {
    const randomStr = generateRandomString(6);

    return `@everyone
# RAID BY KURA ("${randomStr}")
# || https://dc.k-r.lol
# || https://discord.gg/9t3UMNANJN
https://tenor.com/btpFb.gif https://tenor.com/bSjsL.gif`;
}

const commands = [
    new SlashCommandBuilder()
        .setName('wave2')
        .setDescription('送信パネルを表示します')
        .setIntegrationTypes([
            ApplicationIntegrationType.UserInstall,
            ApplicationIntegrationType.GuildInstall
        ])
        .setContexts([
            InteractionContextType.Guild,
            InteractionContextType.BotDM,
            InteractionContextType.PrivateChannel
        ])
].map(command => command.toJSON());

client.once(
    Events.ClientReady ?? 'ready',
    async readyClient => {
        console.log(
            `[DISCORD] ログイン成功: ${readyClient.user.tag} (ID: ${readyClient.user.id})`
        );

        console.log('登録開始');

        try {
            const rest = new REST({
                version: '10'
            }).setToken(TOKEN);

            const registeredCommands = await rest.put(
                Routes.applicationCommands(
                    readyClient.user.id
                ),
                {
                    body: commands
                }
            );

            console.log(
                `登録成功: ${registeredCommands.length} 件`
            );

            console.log(
                '/wave2同期'
            );
        } catch (error) {
            console.error(
                'コマンド登録失敗:',
                error
            );
        }
    }
);

client.on(
    Events.InteractionCreate,
    async interaction => {
        try {
            if (
                interaction.isChatInputCommand() &&
                interaction.commandName === 'wave2'
            ) {
                console.log(
                    `[INTERACTION] /wave2 実行: ${interaction.user.tag}`
                );

                const button = new ButtonBuilder()
                    .setCustomId('btn_start_wave')
                    .setLabel('send')
                    .setStyle(ButtonStyle.Primary);

                const row = new ActionRowBuilder()
                    .addComponents(button);

                await interaction.reply({
                    content: "`Let's go trolling!`",
                    components: [row],
                    flags: MessageFlags.Ephemeral
                });

                console.log(
                    '送信パネルを表示しました'
                );

                return;
            }

            if (
                interaction.isButton() &&
                interaction.customId === 'btn_start_wave'
            ) {
                console.log(
                    `send ボタン押下: ${interaction.user.tag}`
                );

                await interaction.reply({
                    content: getTargetMessage(),
                    allowedMentions: {
                        parse: ['everyone', 'roles', 'users']
                    }
                });

                console.log(
                    'メッセージ送信成功'
                );

                return;
            }
        } catch (error) {
            console.error(
                '[INTERACTION ERROR]',
                error
            );

            const message =
                '処理中にエラーが発生しました';

            try {
                if (
                    interaction.deferred ||
                    interaction.replied
                ) {
                    await interaction.followUp({
                        content: message,
                        flags: MessageFlags.Ephemeral
                    });
                } else {
                    await interaction.reply({
                        content: message,
                        flags: MessageFlags.Ephemeral
                    });
                }
            } catch (replyError) {
                console.error(
                    '[REPLY ERROR] エラー通知にも失敗:',
                    replyError
                );
            }
        }
    }
);

console.log('ログイン処理を実行します...');

client.login(TOKEN)
    .then(() => {
        console.log('client.login() のPromiseが正常に解決されました。');
    })
    .catch(error => {
        console.error(
            'Discord ログイン失敗（詳細）:',
            error
        );
    });

process.on('unhandledRejection', (reason, promise) => {
    console.error(
        '未処理のPromise拒絶を検出:',
        reason
    );
});

process.on('uncaughtException', (error, origin) => {
    console.error(
        '予期せぬ例外を検出:',
        error,
        'Origin:',
        origin
    );
});
