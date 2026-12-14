'use strict';

const CPU_NEWS_DELAY = 0.45;

let cpuLevel = Number.isInteger(saved.get('cpuLevel', 1)) ? THREE.MathUtils.clamp(saved.get('cpuLevel', 1), 0, CPU_ADAPTIVE) : 1;
let cpuNews = null;
const cpuSavedAdaptive = newAdaptive({
  skill: saved.get('cpuSkill', 1), book: saved.get('cpuBook', null), top: CPU_LEVELS.length - 1,
  save: (skill, book) => { saved.set('cpuSkill', skill); saved.set('cpuBook', book); },
});

// The saved CPU level for the mode line: at ADAPTIVE, the saved Adaptive state's level and skill.
const cpuLabel = () => cpuLevel < CPU_ADAPTIVE ? CPU_LEVEL_NAMES[cpuLevel]
  : `ADAPTIVE (${cpuSkillName(cpuSavedAdaptive.skill)} ${cpuSavedAdaptive.skill.toFixed(1)})`;
// side i's level in Attract mode, shown in its bottom corner as it adapts
const cpuLevelText = i => `ADAPTIVE · ${cpus[i].name} ${cpus[i].skill.toFixed(1)}`;
// the saved CPU level on the title screen
const cpuShowLevel = () => { $('cpu-level').textContent = `cpu: ${CPU_LEVEL_NAMES[cpuLevel].toLowerCase()}`; };
cpuShowLevel();
// The next CPU level, saved and told (D).
function cycleCpuLevel() {
  cpuLevel = (cpuLevel + 1) % (CPU_ADAPTIVE + 1);
  saved.set('cpuLevel', cpuLevel);
  cpuShowLevel();
  notice(`CPU: ${CPU_LEVEL_NAMES[cpuLevel]}`);
}

// Side i's CPU opponent, built fresh as a Match starts, a Playground side changes hands or the Playground's CPU
// level changes: nothing planned, nothing touched, and no level change left to tell. Each side of Attract mode is
// Adaptive from a random skill and learns, saving nothing; the CPU opponent of a one-player Match at the ADAPTIVE
// level learns into the saved Adaptive state; any other side at the ADAPTIVE level (the Playground's) follows
// that state read only; at a fixed level it plays that level.
function cpuBuild(i) {
  cpuNews = null;
  const top = CPU_LEVELS.length - 1;
  if (ATTRACT()) return newCpu({ adaptive: newAdaptive({ skill: random() * top, top }), learns: true, random });
  if (cpuLevel !== CPU_ADAPTIVE) return newCpu({ level: cpuLevel, random });
  return newCpu({ adaptive: cpuSavedAdaptive, learns: players === 1 && i === 1, random });
}

// A Court touch of a CPU side's Paddle, handed to its CPU opponent.
function cpuTouched(event) {
  const i = sideIndex(event.paddle);
  if (ctrl[i] === 'cpu') cpus[i].touched(event);
}

// Every CPU side told a Rally of a Match ended past player `loser` (an Ace if `ace`): a change of an Adaptive
// level is told after a delay, except in Attract mode, where the side tags show it. The mode line is refreshed
// either way: an Adaptive skill it shows moves on every Rally's end, its level's name less often.
function cpuRalliesOver(loser, ace) {
  cpus.forEach((cpu, i) => {
    if (ctrl[i] !== 'cpu') return;
    const change = cpu.rallyOver(loser === i, ace);
    if (change && !ATTRACT()) cpuTell(`CPU ${loser === i ? 'STEPS UP' : 'EASES OFF'}: ${change.now}`);
  });
  showMode();
}

// A CPU level change to tell CPU_NEWS_DELAY after the Miss, once the Points have popped.
function cpuTell(text) {
  cpuNews = { text, t: CPU_NEWS_DELAY };
}

// Every step of play, paused or not by hitstop as the rules are: tells a level change once its delay runs out.
function cpuTick(dt) {
  if (cpuNews && (cpuNews.t -= dt) <= 0) { notice(cpuNews.text); cpuNews = null; }
}
