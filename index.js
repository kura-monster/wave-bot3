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
    PermissionFlagsBits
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
// 投票(Poll)の設定 (ここを変更すれば投票内容が変わります)
// ==========================================
const TARGET_POLL = {
    question: { text: "KURA ON TOP🔥🔥" },
    answers: [
        { text: "KURA ON TOP 1", emoji: "🔥" },
        { text: "KURA ON TOP 2", emoji: "⚡" },
        { text: "KURA ON TOP 3", emoji: "👑" }
    ],
    duration: 24, // 投票期間（時間単位：1〜720時間）
    allowMultiselect: false // 複数選択を許可するか (true / false)
};

const REPEAT_COUNT = 30; // 1回のコマンドで自動連投する回数 (30回)

// ランダムな英数字を生成する関数 (デフォルト10桁)
function generateRandomString(length = 10) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// ("random") を ||ランダム文字列|| (スポイラー表示) に置換する関数
function getFormattedMessage(template) {
    return template.replaceAll('("random")', `||${generateRandomString(10)}||`);
}

// 外部Bot（ユーザーアプリ / 他サーバー導入）対応のスラッシュコマンド定義
const commands = [
    new SlashCommandBuilder()
        .setName('wave2')
        .setDescription('メッセージを送信します')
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

// 安全にメッセージを送信するヘルパー関数 (投票付きが失敗しても投票なしで継続)
async function sendWithPollFallback(sendFn, payload) {
    if (payload.poll) {
        try {
            return await sendFn(payload);
        } catch (pollErr) {
            console.warn('投票(Poll)付き送信が拒否されたため、投票を外して送信します:', pollErr.message);
        }
    }
    // 投票なしでフォールバック送信
    const fallbackPayload = { ...payload };
    delete fallbackPayload.poll;
    return await sendFn(fallbackPayload);
}

// レート制限を考慮した送信ヘルパー
// 429 が返った場合は retry_after 待機後にリトライする (最大3回)
async function sendWithRateLimitRetry(sendFn, payload, maxRetries = 3) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            return await sendWithPollFallback(sendFn, payload);
        } catch (err) {
            // Discord API の 429 (レート制限) を検出
            const isRateLimit = err.status === 429 || err.code === 429 ||
                (err.rawError && err.rawError.retry_after);
            if (isRateLimit && attempt < maxRetries - 1) {
                const retryAfterMs = (err.rawError?.retry_after ?? 1) * 1000 + 200;
                console.warn(`[レート制限] ${retryAfterMs}ms 待機してリトライ (${attempt + 1}/${maxRetries})`);
                await new Promise(r => setTimeout(r, retryAfterMs));
            } else {
                throw err;
            }
        }
    }
}

// 【修正箇所】 'clientReady' から 'ready' に修正
client.once('ready', async () => {
    console.log(`ログイン成功: ${client.user.tag}`);
    
    // スラッシュコマンドの登録 (グローバル同期)
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN);
    try {
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands }
        );
        console.log('スラッシュコマンド (/wave2) を登録・同期しました（外部Bot/ユーザーアプリ対応）。');
    } catch (error) {
        console.error('スラッシュコマンドの同期中にエラーが発生しました:', error);
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    // 【修正箇所】 'wave' から 'wave2' に修正
    if (interaction.commandName === 'wave2') {
        console.log('=== [wave2コマンド実行開始] ===');
        console.log(`実行ユーザー: ${interaction.user.tag} (ID: ${interaction.user.id})`);
        console.log(`Guild ID: ${interaction.guildId || 'なし (DM/ユーザーアプリ)'}`);
        console.log(`Channel ID: ${interaction.channelId}`);

        try {
            // 1. 最初の応答 (自分しか見えない: flags: 64 で非推奨警告を回避)
            await interaction.reply({
                content: '送信します',
                flags: 64
            });
            console.log('[LOG 1] 最初の確認メッセージ(ephemeral)の送信成功');

            // チャンネル取得
            let channel = interaction.channel;
            if (!channel && interaction.channelId) {
                try {
                    channel = await client.channels.fetch(interaction.channelId);
                    console.log('[LOG 2] APIからチャンネルの取得に成功:', channel ? channel.constructor.name : 'null');
                } catch (e) {
                    console.warn('[LOG 2 Warning] APIからのチャンネル取得失敗 (Missing Access等のためfollowUpモードで動作します):', e.message);
                }
            } else {
                console.log('[LOG 2] interaction.channel の初期状態:', channel ? channel.constructor.name : 'null');
            }

            let lastMessageId = null;

            // 2. 30回連続送信
            // Discord のレート制限: チャンネルあたり 5通/5秒 = 最低 1000ms 間隔が必要
            const SEND_INTERVAL_MS = 1100; // 安全マージンを含めた送信間隔

            for (let i = 0; i < REPEAT_COUNT; i++) {
                console.log(`--- [ループ ${i + 1}/${REPEAT_COUNT} 開始] ---`);

                // 1通目は即送信、2通目以降は間隔を空ける
                if (i > 0) {
                    await new Promise(r => setTimeout(r, SEND_INTERVAL_MS));
                }

                let sentMsg = null;
                const messageContent = getFormattedMessage(TARGET_MESSAGE);

                // A. channel.send の試行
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
                        console.log(`[ループ ${i + 1}] channel.send 成功 (Msg ID: ${sentMsg.id})`);
                    } catch (sendErr) {
                        console.warn(`[ループ ${i + 1}] channel.send 失敗:`, sendErr.message);
                    }
                }

                // B. interaction.followUp の試行 (channel.send 失敗/不使用時)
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
                        console.log(`[ループ ${i + 1}] interaction.followUp 成功 (Msg ID: ${sentMsg.id})`);
                    } catch (followErr) {
                        console.error(`[ループ ${i + 1}] interaction.followUp 失敗:`, followErr.message);
                    }
                }

                if (sentMsg) {
                    lastMessageId = sentMsg.id;
                }
            }

        } catch (error) {
            console.error('wave2コマンドの実行中にエラーが発生しました:', error);
        }
    }
});

if (!process.env.DISCORD_BOT_TOKEN || process.env.DISCORD_BOT_TOKEN === 'YOUR_DISCORD_BOT_TOKEN_HERE') {
    console.error('【エラー】 .env ファイルを作成し、DISCORD_BOT_TOKEN を設定してください。');
} else {
    client.login(process.env.DISCORD_BOT_TOKEN);
}
