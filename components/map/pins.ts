/**
 * Marker elements. Every pin is a label with a pointer directly under it whose tip is the bottom
 * centre of the element, so with MapLibre's `anchor: "bottom"` the tip sits on the coordinate.
 * Text is set with textContent, never as HTML.
 */
function pin(label: string, text: string, tone: string, pointer: string): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", label);
  el.className = "group flex cursor-pointer flex-col items-center focus-visible:outline-none";
  const body = document.createElement("span");
  body.className = `rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap shadow-lift transition-transform group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-ink group-focus-visible:ring-offset-2 ${tone}`;
  body.textContent = text;
  const tip = document.createElement("span");
  tip.dataset.pointer = "";
  tip.className = `-mt-px h-0 w-0 border-x-[7px] border-t-[9px] border-x-transparent ${pointer}`;
  el.append(body, tip);
  return el;
}

export function pricePin(text: string, label: string, selected: boolean): HTMLButtonElement {
  const el = selected
    ? pin(label, text, "bg-brand-900 text-paper ring-2 ring-white scale-110 origin-bottom", "border-t-brand-900")
    : pin(label, text, "bg-brand-500 text-white", "border-t-brand-500");
  el.setAttribute("aria-pressed", String(selected));
  return el;
}

export function clusterPin(count: number, label: string, containsSelected: boolean): HTMLButtonElement {
  return pin(
    label,
    String(count),
    `min-w-10 text-center border-2 bg-white text-ink ${containsSelected ? "border-brand-900 ring-2 ring-brand-900" : "border-brand-500"}`,
    containsSelected ? "border-t-brand-900" : "border-t-brand-500",
  );
}

export function placePin(symbol: string, label: string, selected: boolean): HTMLButtonElement {
  const el = pin(
    label,
    symbol,
    `px-2 py-1 text-base leading-none border ${selected ? "border-brand-600 bg-brand-100 scale-110" : "border-border-strong bg-white"}`,
    selected ? "border-t-brand-600" : "border-t-border-strong",
  );
  el.setAttribute("aria-pressed", String(selected));
  return el;
}

export function homePin(label: string): HTMLDivElement {
  const el = document.createElement("div");
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", label);
  el.className = "flex flex-col items-center";
  const body = document.createElement("span");
  body.className = "rounded-full bg-brand-500 px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-white shadow-lift ring-2 ring-white";
  body.textContent = label;
  const tip = document.createElement("span");
  tip.dataset.pointer = "";
  tip.className = "-mt-px h-0 w-0 border-x-[8px] border-t-[11px] border-x-transparent border-t-brand-500";
  el.append(body, tip);
  return el;
}

export const PLACE_SYMBOL: Record<string, string> = {
  school: "🏫", supermarket: "🛒", park: "🌳", transit: "🚌", healthcare: "⚕️", food: "☕", beach: "🏖️",
};
