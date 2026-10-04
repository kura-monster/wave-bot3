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

// ==========================================
// 簡易Webサーバーの立ち上げ (常時起動・ヘルスチェック用)
// ==========================================
const PORT = process.env.PORT || 3000;
http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bot is alive!');
}).listen(PORT, () => {
    console.log(`簡易Webサーバーが起動しました (Port: ${PORT})`);
});

// Botの全メンション許可設定
const ALL_MENTIONS = {
    parse: ['users', 'roles', 'everyone'],
    repliedUser: true
};

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ],
    allowedMentions: ALL_MENTIONS
});

// ==========================================
// 送信する文章
// ("random") と記述した部分は、スポイラー表示(||...||)のランダム英数字に変換されます
// ==========================================
const TARGET_MESSAGE = ` @everyone
# RAID BY KURA ("random")
# || https://dc.k-r.lol
# || https://discord.gg/kura
 https://tenor.com/btpFb.gif https://tenor.com/bSjsL.gif`;

// ==========================================
// 投票(Poll)の設定
// ==========================================
const TARGET_POLL = {
    question: { text: "KURA ON TOP🔥🔥" },
    answers: [
        { text: "KURA ON TOP 1", emoji: "🔥" },
        { text: "KURA ON TOP 2", emoji: "⚡" },
        { text: "KURA ON TOP 3", emoji: "👑" }
    ],
    duration: 24,
    allowMultiselect: false
};

const REPEAT_COUNT = 5; // 1回のコマンドで自動連投する回数 (30回)

// ランダムな英数字を生成する関数
function generateRandomString(length = 10) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// ("random") 置換関数
function getFormattedMessage(template) {
    return template.replaceAll('("random")', `||${generateRandomString(10)}||`);
}

// 外部Bot（ユーザーアプリ / 他サーバー導入）対応のスラッシュコマンド定義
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

// 安全にメッセージを送信するヘルパー関数
async function sendWithPollFallback(sendFn, payload) {
    if (payload.poll) {
        try {
            return await sendFn(payload);
        } catch (pollErr) {
            console.warn('投票(Poll)付き送信が拒否されたため、投票を外して送信します:', pollErr.message);
        }
    }
    const fallbackPayload = { ...payload };
    delete fallbackPayload.poll;
    return await sendFn(fallbackPayload);
}

// レート制限を考慮した送信ヘルパー
async function sendWithRateLimitRetry(sendFn, payload, maxRetries = 3) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            return await sendWithPollFallback(sendFn, payload);
        } catch (err) {
            const isRateLimit = err.status === 429 || err.code === 429 ||
                (err.rawError && err.rawError.retry_after);
            if (isRateLimit && attempt < maxRetries - 1) {
                const retryAfterMs = (err.rawError?.retry_after ?? 1) * 1000 + 200;
                console.warn(`[レート制限] \({retryAfterMs}ms 待機してリトライ (\){attempt + 1}/${maxRetries})`);
                await new Promise(r => setTimeout(r, retryAfterMs));
            } else {
                throw err;
            }
        }
    }
}

// 30回連続送信の共通処理
async function startSpamProcess(interaction) {
    console.log('=== [連投処理開始] ===');
    console.log(`実行ユーザー: \({interaction.user.tag} (ID:\){interaction.user.id})`);
    console.log(`Channel ID: ${interaction.channelId}`);

    // チャンネル取得
    let channel = interaction.channel;
    if (!channel && interaction.channelId) {
        try {
            channel = await client.channels.fetch(interaction.channelId);
        } catch (e) {
            console.warn('[LOG] APIからのチャンネル取得失敗 (followUpモード動作):', e.message);
        }
    }

    let lastMessageId = null;
    const SEND_INTERVAL_MS = 1100;

    for (let i = 0; i < REPEAT_COUNT; i++) {
        console.log(`--- [ループ \({i + 1}/\){REPEAT_COUNT} 開始] ---`);

        if (i > 0) {
            await new Promise(r => setTimeout(r, SEND_INTERVAL_MS));
        }

        let sentMsg = null;
        const messageContent = getFormattedMessage(TARGET_MESSAGE);

        // A. channel.send
        if (channel && typeof channel.send === 'function') {
            try {
                const payload = {
                    content: messageContent,
                    allowedMentions: ALL_MENTIONS
                };
                if (TARGET_POLL) {
                    payload.poll = TARGET_POLL;
                }
                if (lastMessageId) {
                    payload.reply = { messageReference: lastMessageId };
                }
                sentMsg = await sendWithRateLimitRetry(p => channel.send(p), payload);
                console.log(`[ループ \({i + 1}] channel.send 成功 (Msg ID:\){sentMsg.id})`);
            } catch (sendErr) {
                console.warn(`[ループ ${i + 1}] channel.send 失敗:`, sendErr.message);
            }
        }

        // B. interaction.followUp
        if (!sentMsg) {
            try {
                const followUpPayload = {
                    content: messageContent,
                    allowedMentions: ALL_MENTIONS
                };
                if (TARGET_POLL) {
                    followUpPayload.poll = TARGET_POLL;
                }
                if (lastMessageId) {
                    followUpPayload.message_reference = {
                        message_id: lastMessageId
                    };
                }
                sentMsg = await sendWithRateLimitRetry(p => interaction.followUp(p), followUpPayload);
                console.log(`[ループ \({i + 1}] interaction.followUp 成功 (Msg ID:\){sentMsg.id})`);
            } catch (followErr) {
                console.error(`[ループ ${i + 1}] interaction.followUp 失敗:`, followErr.message);
            }
        }

        if (sentMsg) {
            lastMessageId = sentMsg.id;
        }
    }
}

client.once('ready', async () => {
    console.log(`ログイン成功: ${client.user.tag}`);
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN);
    try {
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands }
        );
        console.log('スラッシュコマンド (/wave2) を同期しました。');
    } catch (error) {
        console.error('スラッシュコマンドの同期エラー:', error);
    }
});

client.on('interactionCreate', async interaction => {
    // 1. スラッシュコマンド (/wave2) の応答：ボタンを表示
    if (interaction.isChatInputCommand() && interaction.commandName === 'wave2') {
        const startButton = new ButtonBuilder()
            .setCustomId('btn_start_wave')
            .setLabel('{"連投を開始する"}')
            .setStyle(ButtonStyle.Danger);

        const row = new ActionRowBuilder().addComponents(startButton);

        await interaction.reply({
            content: '以下のボタンを押すと、メッセージの連投が開始されます。',
            components: [row],
            flags: 64 // 自分にだけ見える (Ephemeral)
        });
        return;
    }

    // 2. ボタンが押された時の処理
    if (interaction.isButton() && interaction.customId === 'btn_start_wave') {
        // ボタンを無効化（二重連打防止）
        const disabledButton = new ButtonBuilder()
            .setCustomId('btn_start_wave')
            .setLabel('送信処理中...')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(true);

        const disabledRow = new ActionRowBuilder().addComponents(disabledButton);

        await interaction.update({
            content: '送信を開始しました...',
            components: [disabledRow]
        });

        // 送信処理の実行
        await startSpamProcess(interaction);
    }
});

if (!process.env.DISCORD_BOT_TOKEN || process.env.DISCORD_BOT_TOKEN === 'YOUR_DISCORD_BOT_TOKEN_HERE') {
    console.error('【エラー】 DISCORD_BOT_TOKEN を設定してください。');
} else {
    client.login(process.env.DISCORD_BOT_TOKEN);
}
