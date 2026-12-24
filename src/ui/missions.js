import { $, modal } from "./kit.js";
import { until } from "./rules.js";
import { missionsOf } from "../../shared/missions.js";
import { dayOf } from "../../shared/daily.js";
// Today's missions with how far this player is.
export function progress(profile, now = Date.now()) {
  const date = dayOf(now),
    done = profile?.quests?.date === date ? profile.quests.done : {};
  return missionsOf(date).map((m) => ({
    ...m,
    have: Math.min(m.need, done[m.id] || 0),
  }));
}
export const tally = (profile) => {
  const list = progress(profile);
  return `${list.filter((m) => m.have >= m.need).length}/${list.length}`;
};
export function openMissions(profile, play) {
  const list = progress(profile),
    end = (Math.floor(Date.now() / 864e5) + 1) * 864e5;
  modal(
    `<h2>Today's missions</h2><ul class="missions">${list
      .map((m) => {
        const ok = m.have >= m.need;
        return `<li class="${ok ? "ok" : ""}"><b>${m.text}</b><span class="bar"><i style="width:${(m.have / m.need) * 100}%"></i></span><small>${ok ? "Done" : `${m.have} of ${m.need}`}</small><em>+${m.coins}</em></li>`;
      })
      .join(
        "",
      )}</ul><p>They count in every match against others, bots too. New ones in ${until(end - Date.now())}.</p><button class="go" id="mplay">Play vs bots</button>`,
  );
  $("#mplay").onclick = play;
}
