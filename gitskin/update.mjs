import {readFile, writeFile} from "node:fs/promises";
import {normalize, renderGraph, themeOf} from "./graph.mjs";

const token = process.env.GITSKIN_READ_TOKEN;
const owner = process.env.GITHUB_REPOSITORY_OWNER;

if (!token || !owner) {
  throw Error("Missing GitHub token or owner");
}

const end = new Date();
const from = new Date(Date.UTC(
  end.getUTCFullYear(),
  end.getUTCMonth(),
  end.getUTCDate() - 364
));

const query = `
query($login: String!, $from: DateTime!, $to: DateTime!) {
  viewer { login }
  user(login: $login) {
    login
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}`;

const response = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${token}\`,
    "Content-Type": "application/json",
    "User-Agent": "GitSkin"
  },
  body: JSON.stringify({
    query,
    variables: {
      login: owner,
      from: from.toISOString(),
      to: end.toISOString()
    }
  })
});

if (!response.ok) {
  throw Error("GitHub API error: " + response.status);
}

const json = await response.json();

if (
  json.errors?.length ||
  json.data?.viewer?.login?.toLowerCase() !== owner.toLowerCase()
) {
  throw Error("GitHub API request failed");
}

const weeks = json.data?.user?.contributionsCollection
  ?.contributionCalendar?.weeks;

const days = (weeks || [])
  .flatMap(w => w.contributionDays || [])
  .filter(d =>
    d.date >= from.toISOString().slice(0, 10) &&
    d.date <= end.toISOString().slice(0, 10)
  );

console.log("Calendar days received:", days.length);

const calendar = normalize({days});

const theme = themeOf(
  JSON.parse(await readFile("gitskin/theme.json", "utf8"))
);

await writeFile(
  "gitskin/contributions.svg",
  renderGraph(calendar, theme)
);

console.log("GitSkin graph updated successfully");
