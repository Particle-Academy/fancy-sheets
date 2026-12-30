// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SheetWorkbook } from "../src/components/SheetWorkbook/SheetWorkbook";
import { createEmptyWorkbook } from "../src/types/sheet";
import { contrasts, tooFaint } from "./contrast-of";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];
function mount(el: ReactElement): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(el));
  return host;
}
afterEach(() => {
  act(() => roots.splice(0).forEach((r) => r.unmount()));
  document.body.innerHTML = "";
});

const LOOKS = [false, true].flatMap((dark) => [false, true].map((hover) => ({ dark, hover })));

// Each test mounts a whole workbook, which takes seconds on a busy machine.
describe("the workbook", { timeout: 30_000 }, () => {
  const workbook = () => {
    const w = createEmptyWorkbook();
    const first = w.sheets[0]!;
    return { ...w, sheets: [{ ...first, cells: { A1: { value: "x" } } }, { ...first, id: "second", name: "Second", cells: {} }] };
  };

  it.each(LOOKS)("keeps every text at 4.5:1, the sheet buttons included (dark: $dark, hover: $hover)", (look) => {
    const host = mount(<SheetWorkbook defaultData={workbook() as never} />);
    const texts = contrasts(host, look).map((c) => c.text);
    expect(texts).toEqual(expect.arrayContaining(["+", "Second", "A", "x"]));
    expect(texts.some((t) => t.startsWith("icon in Delete sheet"))).toBe(true);
    expect(tooFaint(host, look)).toEqual([]);
  });
});
