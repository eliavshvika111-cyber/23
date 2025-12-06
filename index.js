const express = require("express");
const app = express();
app.get("/", (req, res) => res.send("Music Bot is alive!"));
app.listen(3000);

// Discord imports
const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes } = require("discord.js");
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus } = require("@discordjs/voice");
const ytSearch = require("yt-search");
const play = require("play-dl");

// ENV
const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

// Create client
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates
    ]
});

// Music queue
let queue = [];
let player = createAudioPlayer();
let connection = null;

// Register slash commands
const commands = [
    new SlashCommandBuilder().setName("play").setDescription("נגן שיר")
        .addStringOption(option =>
            option.setName("song").setDescription("שם שיר או לינק").setRequired(true)
        ),
    new SlashCommandBuilder().setName("skip").setDescription("דלג על שיר"),
    new SlashCommandBuilder().setName("pause").setDescription("עצור שיר"),
    new SlashCommandBuilder().setName("resume").setDescription("המשך שיר"),
    new SlashCommandBuilder().setName("stop").setDescription("עצור נגן"),
    new SlashCommandBuilder().setName("queue").setDescription("הראה תור שירים")
].map(cmd => cmd.toJSON());

const rest = new REST({ version: "10" }).setToken(TOKEN);
rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands })
    .then(() => console.log("Music commands loaded"))
    .catch(console.error);

async function playNext(interaction) {
    if (queue.length === 0) {
        player.stop();
        return;
    }

    const nextSong = queue.shift();
    const stream = await play.stream(nextSong.url);
    const resource = createAudioResource(stream.stream, { inputType: stream.type });

    player.play(resource);

    if (interaction) {
        interaction.reply("🎶 מנגן עכשיו: **" + nextSong.title + "**");
    }
}

client.on("ready", () => {
    console.log(`Logged in as ${client.user.tag}`);
});

client.on("interactionCreate", async interaction => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === "play") {
        const songName = interaction.options.getString("song");

        const voiceChannel = interaction.member.voice.channel;
        if (!voiceChannel) return interaction.reply("❌ אתה חייב להיות בחדר קול.");

        connection = joinVoiceChannel({
            channelId: voiceChannel.id,
            guildId: interaction.guild.id,
            adapterCreator: interaction.guild.voiceAdapterCreator
        });

        const result = await ytSearch(songName);
        if (!result.videos.length) return interaction.reply("❌ לא נמצא שיר.");

        const song = {
            title: result.videos[0].title,
            url: result.videos[0].url
        };

        queue.push(song);

        if (player.state.status !== AudioPlayerStatus.Playing) {
            playNext(interaction);
        } else {
            interaction.reply("🎵 נוסף לתור: **" + song.title + "**");
        }
    }

    if (interaction.commandName === "skip") {
        player.stop();
        playNext(interaction);
    }

    if (interaction.commandName === "pause") {
        player.pause();
        interaction.reply("⏸️ השיר נעצר.");
    }

    if (interaction.commandName === "resume") {
        player.unpause();
        interaction.reply("▶️ השיר הוחזר.");
    }

    if (interaction.commandName === "stop") {
        queue = [];
        player.stop();
        interaction.reply("🛑 הנגן נעצר.");
    }

    if (interaction.commandName === "queue") {
        if (queue.length === 0) return interaction.reply("📭 התור ריק.");
        
        const list = queue.map((s, i) => `${i+1}. ${s.title}`).join("\n");
        interaction.reply("🎶 **תור שירים:**\n" + list);
    }
});

client.login(TOKEN);
