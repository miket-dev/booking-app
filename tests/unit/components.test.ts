import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { DayCell } from "@/components/ui/day-cell";
import { Field, Select } from "@/components/ui/field";
import { SlotCell } from "@/components/ui/slot-cell";

const onSelect = () => {};

describe("SlotCell", () => {
  const render = (props: Partial<Parameters<typeof SlotCell>[0]>) =>
    renderToStaticMarkup(
      createElement(SlotCell, { time: "10:00", capacity: 8, left: 8, onSelect, ...props }),
    );

  test.each([
    [{ left: 8 }, "10:00, свободно 8 мест"],
    [{ left: 3 }, "10:00, свободно 3 места"],
    [{ left: 2 }, "10:00, осталось 2 места"],
    [{ left: 1 }, "10:00, осталось 1 место"],
    [{ left: 2, capacity: 2 }, "10:00, свободно 2 места"],
    [{ left: 1, capacity: 1 }, "10:00, свободно"],
    [{ left: 1, capacity: 1, mixed: true }, "10:00, 1 на 1, свободно"],
    [{ left: 8, selected: true }, "10:00, выбрано, свободно 8 мест"],
  ])("%j can be booked", (props, label) => {
    const html = render(props);
    expect(html).toContain(`aria-label="${label}"`);
    expect(html).not.toContain("disabled=");
  });

  test.each([
    [{ left: 0 }, "10:00, занято"],
    [{ left: -2 }, "10:00, занято"],
    [{ left: 5, mine: true }, "10:00, вы записаны"],
    [{ left: 0, mine: true }, "10:00, вы записаны"],
  ])("%j cannot be booked", (props, label) => {
    const html = render(props);
    expect(html).toContain(`aria-label="${label}"`);
    expect(html).toContain("disabled=");
  });
});

describe("DayCell", () => {
  test.each([
    [null, "записи нет", "width:0%"],
    [0, "всё занято", "width:0%"],
    [-0.2, "всё занято", "width:0%"],
    [0.5, "есть свободное время", "width:50%"],
    [1.2, "есть свободное время", "width:100%"],
  ])("free share %s", (freeShare, status, width) => {
    const html = renderToStaticMarkup(
      createElement(DayCell, { date: "2026-12-25", freeShare, onSelect }),
    );
    expect(html).toContain(`aria-label="пятница, 25 декабря, ${status}"`);
    expect(html).toContain(width);
  });
});

describe.each([
  ["Field", Field],
  ["Select", Select],
])("%s", (_, component) => {
  const render = (props: object) =>
    renderToStaticMarkup(createElement(component as typeof Field, { label: "Код", ...props }));

  test("an error is announced together with the hint", () => {
    const html = render({ error: "Код не подошёл", "aria-describedby": "hint" });
    const errorId = /<p [^>]*\bid="([^"]+)"/.exec(html)?.[1];
    expect(errorId).toBeTruthy();
    expect(html).toContain(`aria-describedby="hint ${errorId}"`);
    expect(html).toContain('aria-invalid="true"');
  });

  test("without an error only the hint remains", () => {
    const html = render({ "aria-describedby": "hint" });
    expect(html).toContain('aria-describedby="hint"');
    expect(html).not.toContain('aria-invalid="true"');
  });
});
