import { act } from "react";

/** Vibe Island fork: an agent's usage bars (QuotaBars.tsx) are one hover and focus target. */
export async function checkQuotaHover(group: HTMLElement, check: (condition: unknown, message: string) => void) {
  const bounds = group.getBoundingClientRect();
  const targets = group.querySelectorAll<HTMLButtonElement>(".quota-bars__target");
  const anchor = group.querySelector(".quota-bars__hover")!;
  const area = anchor.getBoundingClientRect();
  check(targets.length === 1 && area.width === bounds.width && area.height === bounds.height, "整组用量是一个感应区");
  const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 260)); });
  await act(async () => {
    anchor.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  const card = document.querySelector<HTMLElement>(".island-hover-card");
  check(card && getComputedStyle(card).animationName === "none", "悬停后提示立即出现，没有等待和淡入");
  const lines = [...(card?.querySelectorAll(".island-hover-card__line") ?? [])].map((line) => line.textContent);
  check(lines.join("|") === "5 小时 剩余 73%（已用 27%） · 3 小时 0 分后重置|7 天 剩余 38%（已用 62%） · 5 天 0 小时后重置"
    && card!.getBoundingClientRect().top >= bounds.bottom,
    `悬停在下方一次显示两项额度和各自的重置时间：${lines.join("|")}`);
  await act(async () => { anchor.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: document.body })); });
  const background = () => getComputedStyle(group).backgroundColor;
  const resting = background();
  await act(async () => targets[0].focus());
  await settle();
  check(background() !== resting, "聚焦时整组底色加深");
  await act(async () => targets[0].blur());
}
