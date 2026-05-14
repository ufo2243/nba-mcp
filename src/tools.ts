import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod/v4";
import { NBAApiError, statsGet, liveGet, type JsonObject, type QueryParams } from "./nbaClient.js";
import { searchTeams } from "./teams.js";

const ReadOnlyTool = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

const LeagueIdSchema = z.enum(["00", "01", "10", "15", "20"]).default("00");
const SeasonTypeSchema = z
  .enum(["Regular Season", "Playoffs", "Pre Season", "PlayIn", "All Star"])
  .default("Regular Season");
const PerModeSchema = z
  .enum(["Totals", "PerGame", "Per36", "Per48", "Per40", "Per100Possessions"])
  .default("PerGame");
const MeasureTypeSchema = z
  .enum(["Base", "Advanced", "Misc", "Scoring", "Usage", "Four Factors", "Opponent", "Defense"])
  .default("Base");
const SeasonSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Use NBA season format, for example 2025-26.");
const DateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use ISO date format YYYY-MM-DD.");
const LimitSchema = z.number().int().min(1).max(250).default(25);
const GameIdSchema = z.string().regex(/^\d{10}$/, "NBA game IDs are 10 digits.");

export function registerNbaTools(server: McpServer): void {
  server.registerTool(
    "nba_stats_endpoint",
    {
      title: "NBA Stats Endpoint",
      description:
        "Advanced raw stats.nba.com endpoint caller. Use a documented endpoint name and NBA parameter names.",
      inputSchema: z.object({
        endpoint: z
          .string()
          .regex(/^[a-z0-9_]+$/i, "Use an NBA stats endpoint name such as playercareerstats."),
        params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
        limitRows: LimitSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ endpoint, params, limitRows }) =>
      callNba(async () => limitAllDataSets(await statsGet(endpoint, params), limitRows)),
  );

  server.registerTool(
    "nba_search_teams",
    {
      title: "Search NBA Teams",
      description: "Search NBA teams by name, city, abbreviation, slug, or team id.",
      inputSchema: z.object({
        query: z.string().default(""),
      }),
      annotations: ReadOnlyTool,
    },
    async ({ query }) => respond({ teams: searchTeams(query), source: "local-static" }),
  );

  server.registerTool(
    "nba_live_scoreboard",
    {
      title: "NBA Live Scoreboard",
      description: "Get today's NBA live scoreboard from cdn.nba.com.",
      inputSchema: z.object({}),
      annotations: ReadOnlyTool,
    },
    async () => callNba(() => liveGet("scoreboard/todaysScoreboard_00.json")),
  );

  server.registerTool(
    "nba_live_boxscore",
    {
      title: "NBA Live Box Score",
      description: "Get the live box score for a 10-digit NBA game id from cdn.nba.com.",
      inputSchema: z.object({
        gameId: GameIdSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ gameId }) => callNba(() => liveGet(`boxscore/boxscore_${gameId}.json`)),
  );

  server.registerTool(
    "nba_live_play_by_play",
    {
      title: "NBA Live Play By Play",
      description: "Get live play-by-play actions for a 10-digit NBA game id from cdn.nba.com.",
      inputSchema: z.object({
        gameId: GameIdSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ gameId }) => callNba(() => liveGet(`playbyplay/playbyplay_${gameId}.json`)),
  );

  server.registerTool(
    "nba_live_odds",
    {
      title: "NBA Live Odds",
      description: "Get live betting odds for today's games from cdn.nba.com when available.",
      inputSchema: z.object({}),
      annotations: ReadOnlyTool,
    },
    async () => callNba(() => liveGet("odds/odds_todaysGames.json")),
  );

  server.registerTool(
    "nba_schedule_by_date",
    {
      title: "NBA Schedule By Date",
      description: "Get NBA schedule and scores for a specific date via stats.nba.com scoreboardv2.",
      inputSchema: z.object({
        date: DateSchema,
        leagueId: LeagueIdSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ date, leagueId }) =>
      callNba(() =>
        statsGet("scoreboardv2", {
          DayOffset: 0,
          GameDate: toStatsDate(date),
          LeagueID: leagueId,
        }),
      ),
  );

  server.registerTool(
    "nba_search_players",
    {
      title: "Search NBA Players",
      description:
        "Search NBA players by name using stats.nba.com playerindex. Defaults to the supplied season and active players only.",
      inputSchema: z.object({
        query: z.string().min(1),
        season: SeasonSchema.optional(),
        activeOnly: z.boolean().default(true),
        historical: z.boolean().default(false),
        leagueId: LeagueIdSchema,
        limit: LimitSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ query, season, activeOnly, historical, leagueId, limit }) =>
      callNba(async () => {
        const data = await statsGet("playerindex", {
          LeagueID: leagueId,
          Season: season,
          Active: activeOnly ? 1 : undefined,
          Historical: historical ? 1 : 0,
        });
        const players = asRows(data, "playerIndex").filter((player) => {
          const haystack = [
            player.playerFirstName,
            player.playerLastName,
            player.playerSlug,
            player.personId,
          ]
            .join(" ")
            .toLowerCase();
          return haystack.includes(query.toLowerCase());
        });

        return {
          players: players.slice(0, limit),
          totalMatches: players.length,
          returnedRows: Math.min(players.length, limit),
        };
      }),
  );

  server.registerTool(
    "nba_player_info",
    {
      title: "NBA Player Info",
      description: "Get biographical and headline information for an NBA player id.",
      inputSchema: z.object({
        playerId: z.number().int().positive(),
        leagueId: LeagueIdSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ playerId, leagueId }) =>
      callNba(() =>
        statsGet("commonplayerinfo", {
          PlayerID: playerId,
          LeagueID: leagueId,
        }),
      ),
  );

  server.registerTool(
    "nba_player_career_stats",
    {
      title: "NBA Player Career Stats",
      description: "Get career and season totals for an NBA player id.",
      inputSchema: z.object({
        playerId: z.number().int().positive(),
        perMode: PerModeSchema,
        leagueId: LeagueIdSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ playerId, perMode, leagueId }) =>
      callNba(() =>
        statsGet("playercareerstats", {
          PlayerID: playerId,
          PerMode: perMode,
          LeagueID: leagueId,
        }),
      ),
  );

  server.registerTool(
    "nba_player_game_log",
    {
      title: "NBA Player Game Log",
      description: "Get game-by-game statistics for an NBA player in a season.",
      inputSchema: z.object({
        playerId: z.number().int().positive(),
        season: SeasonSchema,
        seasonType: SeasonTypeSchema,
        dateFrom: DateSchema.optional(),
        dateTo: DateSchema.optional(),
        leagueId: LeagueIdSchema,
        limit: LimitSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ playerId, season, seasonType, dateFrom, dateTo, leagueId, limit }) =>
      callNba(async () => {
        const data = await statsGet("playergamelog", {
          PlayerID: playerId,
          Season: season,
          SeasonType: seasonType,
          DateFrom: dateFrom ? toStatsDate(dateFrom) : "",
          DateTo: dateTo ? toStatsDate(dateTo) : "",
          LeagueID: leagueId,
        });
        return limitDataSet(data, "playerGameLog", limit);
      }),
  );

  server.registerTool(
    "nba_team_game_log",
    {
      title: "NBA Team Game Log",
      description: "Get game-by-game statistics for an NBA team in a season.",
      inputSchema: z.object({
        teamId: z.number().int().positive(),
        season: SeasonSchema,
        seasonType: SeasonTypeSchema,
        dateFrom: DateSchema.optional(),
        dateTo: DateSchema.optional(),
        leagueId: LeagueIdSchema,
        limit: LimitSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ teamId, season, seasonType, dateFrom, dateTo, leagueId, limit }) =>
      callNba(async () => {
        const data = await statsGet("teamgamelog", {
          TeamID: teamId,
          Season: season,
          SeasonType: seasonType,
          DateFrom: dateFrom ? toStatsDate(dateFrom) : "",
          DateTo: dateTo ? toStatsDate(dateTo) : "",
          LeagueID: leagueId,
        });
        return limitDataSet(data, "teamGameLog", limit);
      }),
  );

  server.registerTool(
    "nba_league_standings",
    {
      title: "NBA League Standings",
      description: "Get NBA standings for a season and season type.",
      inputSchema: z.object({
        season: SeasonSchema,
        seasonType: SeasonTypeSchema,
        leagueId: LeagueIdSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ season, seasonType, leagueId }) =>
      callNba(() =>
        statsGet("leaguestandingsv3", {
          LeagueID: leagueId,
          Season: season,
          SeasonType: seasonType,
        }),
      ),
  );

  server.registerTool(
    "nba_league_player_stats",
    {
      title: "NBA League Player Stats",
      description: "Get league-wide player statistics for a season. Results are limited by default.",
      inputSchema: z.object({
        season: SeasonSchema,
        seasonType: SeasonTypeSchema,
        perMode: PerModeSchema,
        measureType: MeasureTypeSchema,
        teamId: z.number().int().nonnegative().default(0),
        lastNGames: z.number().int().min(0).default(0),
        leagueId: LeagueIdSchema,
        limit: LimitSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ season, seasonType, perMode, measureType, teamId, lastNGames, leagueId, limit }) =>
      callNba(async () => {
        const data = await statsGet("leaguedashplayerstats", {
          ...leagueDashDefaults(leagueId),
          Season: season,
          SeasonType: seasonType,
          PerMode: perMode,
          MeasureType: measureType,
          TeamID: teamId,
          LastNGames: lastNGames,
        });
        return limitDataSet(data, "leagueDashPlayerStats", limit);
      }),
  );

  server.registerTool(
    "nba_league_team_stats",
    {
      title: "NBA League Team Stats",
      description: "Get league-wide team statistics for a season. Results are limited by default.",
      inputSchema: z.object({
        season: SeasonSchema,
        seasonType: SeasonTypeSchema,
        perMode: PerModeSchema,
        measureType: MeasureTypeSchema,
        lastNGames: z.number().int().min(0).default(0),
        leagueId: LeagueIdSchema,
        limit: LimitSchema,
      }),
      annotations: ReadOnlyTool,
    },
    async ({ season, seasonType, perMode, measureType, lastNGames, leagueId, limit }) =>
      callNba(async () => {
        const data = await statsGet("leaguedashteamstats", {
          ...leagueDashDefaults(leagueId),
          Season: season,
          SeasonType: seasonType,
          PerMode: perMode,
          MeasureType: measureType,
          LastNGames: lastNGames,
        });
        return limitDataSet(data, "leagueDashTeamStats", limit);
      }),
  );
}

async function callNba<T>(fn: () => Promise<T>): Promise<CallToolResult> {
  try {
    const data = await fn();
    return respond(data);
  } catch (error) {
    return errorResult(error);
  }
}

function respond(data: unknown): CallToolResult {
  const payload = { data };
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

function errorResult(error: unknown): CallToolResult {
  const details =
    error instanceof NBAApiError
      ? {
          name: error.name,
          message: error.message,
          url: error.url,
          statusCode: error.statusCode,
          responseBody: error.responseBody,
        }
      : {
          name: error instanceof Error ? error.name : "Error",
          message: error instanceof Error ? error.message : String(error),
        };

  return {
    isError: true,
    content: [{ type: "text", text: JSON.stringify({ error: details }, null, 2) }],
    structuredContent: { error: details },
  };
}

function leagueDashDefaults(leagueId: string): QueryParams {
  return {
    College: "",
    Conference: "",
    Country: "",
    DateFrom: "",
    DateTo: "",
    Division: "",
    DraftPick: "",
    DraftYear: "",
    GameScope: "",
    GameSegment: "",
    Height: "",
    LeagueID: leagueId,
    Location: "",
    Month: 0,
    OpponentTeamID: 0,
    Outcome: "",
    PORound: 0,
    PaceAdjust: "N",
    Period: 0,
    PlayerExperience: "",
    PlayerPosition: "",
    PlusMinus: "N",
    Rank: "N",
    SeasonSegment: "",
    ShotClockRange: "",
    StarterBench: "",
    TeamID: 0,
    TwoWay: 0,
    VsConference: "",
    VsDivision: "",
    Weight: "",
  };
}

function limitDataSet(data: JsonObject, key: string, limit: number): JsonObject {
  const rows = asRows(data, key);
  if (rows.length === 0) {
    return data;
  }

  return {
    ...data,
    [key]: rows.slice(0, limit),
    meta: {
      ...asObject(data.meta),
      [key]: {
        totalRows: rows.length,
        returnedRows: Math.min(rows.length, limit),
      },
    },
  };
}

function limitAllDataSets(data: JsonObject, limit: number): JsonObject {
  const limited: JsonObject = { ...data };
  const meta: JsonObject = {};

  for (const [key, value] of Object.entries(data)) {
    if (!Array.isArray(value)) {
      continue;
    }

    limited[key] = value.slice(0, limit);
    meta[key] = {
      totalRows: value.length,
      returnedRows: Math.min(value.length, limit),
    };
  }

  return Object.keys(meta).length > 0 ? { ...limited, meta } : limited;
}

function asRows(data: JsonObject, key: string): JsonObject[] {
  const value = data[key];
  return Array.isArray(value) ? value.filter(isObject) : [];
}

function asObject(value: unknown): JsonObject {
  return isObject(value) ? value : {};
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toStatsDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${month}/${day}/${year}`;
}
