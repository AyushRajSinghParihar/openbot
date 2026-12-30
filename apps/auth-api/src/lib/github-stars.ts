const githubStars = Number(import.meta.env.VITE_OPENBOT_GITHUB_STARS) || 16_585;

export const GITHUB_STAR_COUNT = githubStars < 1_000 ? String(githubStars) : `${(githubStars / 1_000).toFixed(1)}k`;
