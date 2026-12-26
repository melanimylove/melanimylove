import {readFile,writeFile,mkdir} from "node:fs/promises";
import {normalize,renderGraph,themeOf} from "./graph.mjs";

const token=process.env.GITSKIN_READ_TOKEN;
if(!token) throw Error("Missing GITSKIN_READ_TOKEN secret. Nothing was published.");
const owner=process.env.GITHUB_REPOSITORY_OWNER;
if(!owner) throw Error("No repository owner provided.");
const query=`query { viewer { login contributionsCollection { contributionCalendar { weeks { contributionDays { date contributionCount contributionLevel } } } } } }`;
const response=await fetch("https://api.github.com/graphql",{
  method:"POST", headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json","User-Agent":"GitSkin"},
  body:JSON.stringify({query})
});
if(!response.ok) throw Error("GitHub API request failed: "+response.status);
const json=await response.json();
if(json.errors?.length || !json.data?.viewer) throw Error("GitHub GraphQL request failed; check the read token.");
if(json.data.viewer.login.toLowerCase()!==owner.toLowerCase()) throw Error("Token must belong to the profile repository owner.");
const theme=themeOf(JSON.parse(await readFile("gitskin/theme.json","utf8")));
const calendar=normalize(json);
await mkdir("gitskin",{recursive:true});
await writeFile("gitskin/contributions.svg",renderGraph(calendar,theme));
console.log("Contribution graph generated; no token or private repository names written.");
