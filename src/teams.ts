export type NBATeam = {
  id: number;
  abbreviation: string;
  city: string;
  name: string;
  fullName: string;
  slug: string;
};

export const nbaTeams: NBATeam[] = [
  { id: 1610612737, abbreviation: "ATL", city: "Atlanta", name: "Hawks", fullName: "Atlanta Hawks", slug: "hawks" },
  { id: 1610612738, abbreviation: "BOS", city: "Boston", name: "Celtics", fullName: "Boston Celtics", slug: "celtics" },
  { id: 1610612751, abbreviation: "BKN", city: "Brooklyn", name: "Nets", fullName: "Brooklyn Nets", slug: "nets" },
  { id: 1610612766, abbreviation: "CHA", city: "Charlotte", name: "Hornets", fullName: "Charlotte Hornets", slug: "hornets" },
  { id: 1610612741, abbreviation: "CHI", city: "Chicago", name: "Bulls", fullName: "Chicago Bulls", slug: "bulls" },
  { id: 1610612739, abbreviation: "CLE", city: "Cleveland", name: "Cavaliers", fullName: "Cleveland Cavaliers", slug: "cavaliers" },
  { id: 1610612742, abbreviation: "DAL", city: "Dallas", name: "Mavericks", fullName: "Dallas Mavericks", slug: "mavericks" },
  { id: 1610612743, abbreviation: "DEN", city: "Denver", name: "Nuggets", fullName: "Denver Nuggets", slug: "nuggets" },
  { id: 1610612765, abbreviation: "DET", city: "Detroit", name: "Pistons", fullName: "Detroit Pistons", slug: "pistons" },
  { id: 1610612744, abbreviation: "GSW", city: "Golden State", name: "Warriors", fullName: "Golden State Warriors", slug: "warriors" },
  { id: 1610612745, abbreviation: "HOU", city: "Houston", name: "Rockets", fullName: "Houston Rockets", slug: "rockets" },
  { id: 1610612754, abbreviation: "IND", city: "Indiana", name: "Pacers", fullName: "Indiana Pacers", slug: "pacers" },
  { id: 1610612746, abbreviation: "LAC", city: "LA", name: "Clippers", fullName: "LA Clippers", slug: "clippers" },
  { id: 1610612747, abbreviation: "LAL", city: "Los Angeles", name: "Lakers", fullName: "Los Angeles Lakers", slug: "lakers" },
  { id: 1610612763, abbreviation: "MEM", city: "Memphis", name: "Grizzlies", fullName: "Memphis Grizzlies", slug: "grizzlies" },
  { id: 1610612748, abbreviation: "MIA", city: "Miami", name: "Heat", fullName: "Miami Heat", slug: "heat" },
  { id: 1610612749, abbreviation: "MIL", city: "Milwaukee", name: "Bucks", fullName: "Milwaukee Bucks", slug: "bucks" },
  { id: 1610612750, abbreviation: "MIN", city: "Minnesota", name: "Timberwolves", fullName: "Minnesota Timberwolves", slug: "timberwolves" },
  { id: 1610612740, abbreviation: "NOP", city: "New Orleans", name: "Pelicans", fullName: "New Orleans Pelicans", slug: "pelicans" },
  { id: 1610612752, abbreviation: "NYK", city: "New York", name: "Knicks", fullName: "New York Knicks", slug: "knicks" },
  { id: 1610612760, abbreviation: "OKC", city: "Oklahoma City", name: "Thunder", fullName: "Oklahoma City Thunder", slug: "thunder" },
  { id: 1610612753, abbreviation: "ORL", city: "Orlando", name: "Magic", fullName: "Orlando Magic", slug: "magic" },
  { id: 1610612755, abbreviation: "PHI", city: "Philadelphia", name: "76ers", fullName: "Philadelphia 76ers", slug: "76ers" },
  { id: 1610612756, abbreviation: "PHX", city: "Phoenix", name: "Suns", fullName: "Phoenix Suns", slug: "suns" },
  { id: 1610612757, abbreviation: "POR", city: "Portland", name: "Trail Blazers", fullName: "Portland Trail Blazers", slug: "trail-blazers" },
  { id: 1610612758, abbreviation: "SAC", city: "Sacramento", name: "Kings", fullName: "Sacramento Kings", slug: "kings" },
  { id: 1610612759, abbreviation: "SAS", city: "San Antonio", name: "Spurs", fullName: "San Antonio Spurs", slug: "spurs" },
  { id: 1610612761, abbreviation: "TOR", city: "Toronto", name: "Raptors", fullName: "Toronto Raptors", slug: "raptors" },
  { id: 1610612762, abbreviation: "UTA", city: "Utah", name: "Jazz", fullName: "Utah Jazz", slug: "jazz" },
  { id: 1610612764, abbreviation: "WAS", city: "Washington", name: "Wizards", fullName: "Washington Wizards", slug: "wizards" },
];

export function searchTeams(query: string): NBATeam[] {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) {
    return nbaTeams;
  }

  return nbaTeams.filter((team) => {
    const values = [
      team.id.toString(),
      team.abbreviation,
      team.city,
      team.name,
      team.fullName,
      team.slug,
    ];

    return values.some((value) => normalize(value).includes(normalizedQuery));
  });
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}
