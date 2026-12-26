export const THEME = Object.freeze({
  colors: ["#eee8ea", "#f7d8e2", "#f3b1c9", "#d976a1", "#a83f72"],
  background: "#fff7fa", border: "#f0bfd0", text: "#6b4053",
  radius: 3, title: "Contributions", showTotal: true
});
const LEVELS = ["NONE","FIRST_QUARTILE","SECOND_QUARTILE","THIRD_QUARTILE","FOURTH_QUARTILE"];
const hex = (x, fallback) => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x) ? x : fallback;
const xml = x => String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
export function themeOf(raw={}) {
  return {
    colors: THEME.colors.map((c,i)=>hex(raw.colors?.[i],c)),
    background: hex(raw.background, THEME.background),
    border: hex(raw.border, THEME.border),
    text: hex(raw.text, THEME.text),
    radius: Number.isFinite(+raw.radius) ? Math.min(7,Math.max(0,+raw.radius)) : THEME.radius,
    title: typeof raw.title === "string" ? raw.title.trim().slice(0,48) || THEME.title : THEME.title,
    showTotal: raw.showTotal !== false
  };
}
export function normalize(raw) {
  const c = raw?.data?.viewer?.contributionsCollection?.contributionCalendar
    ?? raw?.data?.user?.contributionsCollection?.contributionCalendar ?? raw?.contributionCalendar ?? raw;
  const source = Array.isArray(c?.weeks) ? c.weeks.flatMap(w => w.contributionDays ?? []) : c?.days;
  if(!Array.isArray(source) || source.length===0 || source.length>370) throw Error("Expected a GitHub contribution calendar with 1–370 days.");
  const byDate = new Map();
  for(const d of source) {
    const date=d.date, count=d.contributionCount ?? d.count;
    if(!validDate(date) || !Number.isInteger(count) || count<0 || count>10000000) throw Error("Invalid date or contribution count.");
    if(byDate.has(date)) throw Error("Duplicate contribution date.");
    let level=LEVELS.indexOf(d.contributionLevel);
    if(level<0) level=count===0?0:count<=2?1:count<=5?2:count<=9?3:4;
    if((count===0 && level!==0)||(count>0 && level===0)) throw Error("Contribution count and level disagree.");
    byDate.set(date,{date,count,level});
  }
  const days=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
  const span=(Date.parse(days.at(-1).date)-Date.parse(days[0].date))/86400000;
  if(span>369) throw Error("Calendar span exceeds one year.");
  return {days,total:days.reduce((a,d)=>a+d.count,0)};
}
export function makeDemo() {
  const today=new Date(), days=[];
  for(let n=364;n>=0;n--) {
    const dt=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-n));
    const x=(n*31+n*n*13+17)%17, count=x<8?0:x<12?1:x<14?4:x<16?7:13;
    days.push({date:dt.toISOString().slice(0,10),count});
  }
  return normalize({days});
}
export function renderGraph(calendar, rawTheme={}, {demo=false,empty=false}={}) {
  const t=themeOf(rawTheme); const W=1000,H=226,step=16.8,cell=13.8,left=45,top=69;
  const out=[`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="graph-title graph-desc">`,
    `<title id="graph-title">${xml(t.title)}</title><desc id="graph-desc">${empty?"Waiting for first update":demo?"Illustrative demo, not actual contributions":xml(calendar.total+" contributions in this calendar")}</desc>`,
    `<rect x="1" y="1" width="998" height="224" rx="17" fill="${t.background}" stroke="${t.border}" stroke-width="2"/>`,
    `<g font-family="Arial, Helvetica, sans-serif" fill="${t.text}"><text x="26" y="34" font-size="20" font-weight="600">${xml(t.title)}</text>`];
  if(empty){
    out.push(`<text x="500" y="120" text-anchor="middle" font-size="18">Waiting for the first GitHub update</text><text x="500" y="150" text-anchor="middle" font-size="13">No activity data has been published yet.</text></g></svg>`);return out.join("");
  }
  if(t.showTotal) out.push(`<text x="974" y="34" text-anchor="end" font-size="14">${demo?"DEMO • ":""}${calendar.total} contributions</text>`);
  else if(demo) out.push('<text x="974" y="34" text-anchor="end" font-size="14">DEMO DATA</text>');
  const start=new Date(calendar.days[0].date+"T00:00:00Z");
  const anchor=start.getTime()-start.getUTCDay()*86400000;
  let previousMonth=-1,lastLabelCol=-3;
  for(const d of calendar.days){
    const stamp=Date.parse(d.date), idx=Math.round((stamp-anchor)/86400000), col=Math.floor(idx/7), row=idx%7;
    const month=new Date(d.date+"T00:00:00Z").getUTCMonth();
    if(month!==previousMonth && col-lastLabelCol>=3) {
      const label=new Date(d.date+"T00:00:00Z").toLocaleString("en",{month:"short",timeZone:"UTC"});
      out.push(`<text x="${left+col*step}" y="59" font-size="11">${label}</text>`);lastLabelCol=col;
    }
    previousMonth=month;
    out.push(`<rect x="${(left+col*step).toFixed(2)}" y="${(top+row*step).toFixed(2)}" width="${cell}" height="${cell}" rx="${Math.min(t.radius,cell/2)}" fill="${t.colors[d.level]}"><title>${d.date}: ${d.count} contributions</title></rect>`);
  }
  for(const [i,l] of [[1,"Mon"],[3,"Wed"],[5,"Fri"]]) out.push(`<text x="36" y="${top+i*step+10}" text-anchor="end" font-size="10">${l}</text>`);
  out.push('<text x="815" y="206" text-anchor="end" font-size="10">Less</text>');
  t.colors.forEach((v,i)=>out.push(`<rect x="${823+i*17}" y="195" width="13" height="13" rx="3" fill="${v}"/>`));
  out.push('<text x="913" y="206" font-size="10">More</text></g></svg>');
  return out.join("");
}
