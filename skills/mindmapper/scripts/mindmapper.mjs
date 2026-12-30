import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
// packages/format/dist/blank.js
const blank = (id, b) => ({
	id,
	title: "",
	kind: "",
	note: "",
	detail: "",
	fields: [],
	color: "plain",
	parent: null,
	x: 0,
	y: 0,
	open: true,
	...b
});
/** An id no block of the board has. */
const newId = (b) => {
	let n = b.blocks.length + 1;
	while (b.blocks.some((x) => x.id === "b" + n)) n++;
	return "b" + n;
};
// packages/format/dist/palette.js
const COLORS = [
	"plain",
	"yellow",
	"coral",
	"blue",
	"green",
	"lilac"
];
let palette = {
	plain: "#e9e6f0",
	yellow: "#ffd84d",
	coral: "#ff9f8a",
	blue: "#8fc7ff",
	green: "#8edcae",
	lilac: "#ceb9ff"
};
const named = (c) => COLORS.includes(c);
const isColor = (c) => named(c) || /^#[0-9a-f]{6}$/.test(c);
const hexOf = (c) => named(c) ? palette[c] : isColor(c) ? c : palette.plain;
function inkOn(c) {
	const [r, g, b] = [
		1,
		3,
		5
	].map((i) => parseInt(hexOf(c).slice(i, i + 2), 16) / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
	const l = .2126 * r + .7152 * g + .0722 * b;
	return (l + .05) / .0637 >= 1.05 / (l + .05) ? "#211d2e" : "#ffffff";
}
// packages/format/dist/tree.js
const kidsOf = (board, id) => board.blocks.filter((b) => (b.parent || null) === (id || null));
const find = (board, id) => board.blocks.find((b) => b.id === id);
const nameOf$1 = (board, id) => find(board, id)?.title || "Untitled";
/** The names of everything a block sits in, outermost first. */
function pathOf(board, b) {
	const p = [];
	for (let x = find(board, b.parent); x; x = find(board, x.parent)) p.unshift(x.title || "Untitled");
	return p.join(" / ");
}
/** For ids that are known to be on the board. */
function must(board, id) {
	const b = find(board, id);
	if (!b) throw new Error(`No block ${id}`);
	return b;
}
function within(board, id, ancestor) {
	for (let b = find(board, id); b; b = find(board, b.parent)) if (b.id === ancestor) return true;
	return false;
}
/** Blocks by what they are in, null for the board itself. Each group keeps their order. */
function byParent(blocks) {
	const groups = /* @__PURE__ */ new Map();
	for (const b of blocks) {
		const p = b.parent || null, g = groups.get(p);
		if (g) g.push(b);
		else groups.set(p, [b]);
	}
	return groups;
}
function rootOf(board, id) {
	for (let b = find(board, find(board, id)?.parent); b; b = find(board, b.parent)) if (b.graph) return b.id;
	return null;
}
// packages/format/dist/shape.js
const UNIT = 1e3;
const plus = (p, d) => ({
	x: p.x + d[0],
	y: p.y + d[1]
}), minus = (a, b) => [a.x - b.x, a.y - b.y], next = (dots, i) => (i + 1) % dots.length;
const isBent = (dots, i) => !!(dots[i].out || dots[next(dots, i)].in);
/** The side after dot `i`: its two ends with the points that pull at it. */
function side$1(dots, i) {
	const a = dots[i], b = dots[next(dots, i)], third = (p, q) => ({
		x: p.x + (q.x - p.x) / 3,
		y: p.y + (q.y - p.y) / 3
	});
	if (!isBent(dots, i)) return [
		a,
		third(a, b),
		third(b, a),
		b
	];
	return [
		a,
		plus(a, a.out ?? [0, 0]),
		plus(b, b.in ?? [0, 0]),
		b
	];
}
const along = ([a, b, c, d], t) => {
	const u = 1 - t, f = (k) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k];
	return {
		x: f("x"),
		y: f("y")
	};
};
function stretch(dots, sx, sy, dx = 0, dy = 0) {
	const pull = (p) => p && [p[0] * sx, p[1] * sy];
	return dots.map((d) => {
		const out = {
			x: d.x * sx + dx,
			y: d.y * sy + dy
		};
		if (d.in) out.in = pull(d.in);
		if (d.out) out.out = pull(d.out);
		if (d.soft) out.soft = true;
		return out;
	});
}
/** As an SVG path. `closed` false leaves the last side out, for a shape still being drawn. */
function pathThrough(dots, closed = true) {
	if (!dots.length) return "";
	const n = (v) => Math.round(v * 100) / 100, at = (p) => `${n(p.x)} ${n(p.y)}`;
	let d = "M" + at(dots[0]);
	for (let i = 0; i < dots.length - (closed ? 0 : 1); i++) {
		const [, b, c, e] = side$1(dots, i);
		d += isBent(dots, i) ? `C${at(b)} ${at(c)} ${at(e)}` : "L" + at(e);
	}
	return closed ? d + "Z" : d;
}
/** The shape of a block, `w` by `h`. */
const shapePath = (dots, w, h, x = 0, y = 0) => pathThrough(stretch(dots, w / UNIT, h / UNIT, x, y));
/** The outline as straight pieces, short enough to pass for curves. */
function outline(dots, closed = true) {
	const out = [];
	dots.forEach((d, i) => {
		out.push([d.x, d.y]);
		if (!isBent(dots, i) || !closed && i === dots.length - 1) return;
		const s = side$1(dots, i);
		for (let k = 1; k < 12; k++) {
			const p = along(s, k / 12);
			out.push([p.x, p.y]);
		}
	});
	return out;
}
function around$1(poly) {
	const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys);
	return {
		x,
		y,
		w: Math.max(...xs) - x,
		h: Math.max(...ys) - y
	};
}
const patch = (dots, i, d) => dots.map((o, k) => k === i ? {
	...o,
	...d
} : o);
/** Makes the line run smoothly through a dot. */
function soften(dots, i) {
	const d = dots[i], a = dots[(i + dots.length - 1) % dots.length], b = dots[next(dots, i)], [x, y] = minus(b, a), long = Math.hypot(x, y) || 1, pull = (to, sign) => {
		const k = sign * .35 * Math.hypot(...minus(to, d)) / long;
		return [x * k, y * k];
	};
	return patch(dots, i, {
		in: pull(a, -1),
		out: pull(b, 1),
		soft: true
	});
}
const num$2 = (v) => typeof v === "number" && Number.isFinite(v) ? Math.round(Math.max(-1e5, Math.min(1e5, v))) : null;
/** Unknown data in, a usable shape out, or undefined. */
function cleanShape(raw) {
	const list = typeof raw === "string" ? readShape(raw) : Array.isArray(raw) ? raw.slice(0, 200) : [], dots = [];
	for (const r of list) {
		const x = num$2(r?.x), y = num$2(r?.y);
		if (x === null || y === null) return void 0;
		const d = {
			x,
			y
		};
		for (const k of ["in", "out"]) {
			const p = r[k], a = num$2(p?.[0]), b = num$2(p?.[1]);
			if (a !== null && b !== null && (a || b)) d[k] = [a, b];
		}
		if (r.soft === true) d.soft = true;
		dots.push(d);
	}
	return dots.length > 2 ? dots : void 0;
}
/** On one line, for text: "x,y" for each dot, then what pulls at it on either side, and ~ when it is round. */
const writeShape = (dots) => dots.map((d) => [[d.x, d.y], ...d.in || d.out ? [d.in ?? [0, 0], d.out ?? [0, 0]] : []].join(";") + (d.soft ? "~" : "")).join(" ");
function readShape(text) {
	return text.trim().split(/\s+/).slice(0, 200).map((t) => {
		const [at, a, b] = t.replace("~", "").split(";").map((p) => p.split(",").map(Number));
		return {
			x: at[0],
			y: at[1],
			in: a,
			out: b,
			soft: t.endsWith("~") || void 0
		};
	});
}
function contains(poly, x, y) {
	let inside = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const [ax, ay] = poly[i], [bx, by] = poly[j];
		if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
	}
	return inside;
}
/** How many times a box of half-size `hw` by `hh` around (x, y) could grow before it meets the outline. */
function reach(poly, x, y, hw, hh) {
	let best = 1e400;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const ax = (poly[j][0] - x) / hw, ay = (poly[j][1] - y) / hh, dx = (poly[i][0] - x) / hw - ax, dy = (poly[i][1] - y) / hh - ay;
		for (const t of [
			0,
			1,
			-ax / dx,
			-ay / dy,
			(ay - ax) / (dx - dy),
			-(ax + ay) / (dx + dy)
		]) if (t >= 0 && t <= 1) best = Math.min(best, Math.max(Math.abs(ax + dx * t), Math.abs(ay + dy * t)));
	}
	return best;
}
/** The best place in a shape for the middle of a box, clear of what is there already. */
function room(poly, w, h, taken = []) {
	const at = around$1(poly), hw = Math.max(1, w / 2), hh = Math.max(1, h / 2), cx = at.x + at.w / 2, cy = at.y + at.h / 2;
	let best = {
		x: cx,
		y: cy,
		t: 0
	}, top = -1e400;
	const look = (x, y) => {
		if (!contains(poly, x, y)) return;
		let t = reach(poly, x, y, hw, hh);
		for (const b of taken) t = Math.min(t, Math.max(Math.max(b.x - x, x - b.x - b.w, 0) / hw, Math.max(b.y - y, y - b.y - b.h, 0) / hh));
		const score = Math.min(t, 1.6) - .2 * Math.hypot(x - cx, y - cy) / Math.hypot(at.w, at.h);
		if (score > top) {
			top = score;
			best = {
				x,
				y,
				t
			};
		}
	};
	const N = 13;
	look(cx, cy);
	for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) look(at.x + (i + .5) * at.w / N, at.y + (j + .5) * at.h / N);
	for (let d = .5; d > .05; d /= 2) {
		const { x, y } = best;
		for (const i of [
			-1,
			0,
			1
		]) for (const j of [
			-1,
			0,
			1
		]) look(x + i * d * at.w / N, y + j * d * at.h / N);
	}
	return best;
}
const MARGIN = 8, fits = /* @__PURE__ */ new Map();
/** Whether the boxes lie inside the outline, a little off its line. */
const holds = (poly, kids) => kids.every((b) => {
	const x = b.x + b.w / 2, y = b.y + b.h / 2;
	return contains(poly, x, y) && reach(poly, x, y, b.w / 2 + MARGIN, b.h / 2 + MARGIN) >= 1;
});
/** Whether these fit as they lie, with room left for the text, so that `fitShape` leaves the shape as it is. */
const fitsAsIs = (poly, text, kids) => holds(poly, kids) && room(poly, text.w, text.h, kids).t >= 1;
/**
* How to draw a shape of `w` by `h` so that its text and what is inside fit. It never gets smaller than it is, and this
* changes nothing on the board: with the contents gone it is drawn at its own size again.
*/
function fitShape(dots, w, h, text, kids) {
	const key = JSON.stringify([
		dots,
		w,
		h,
		text,
		kids
	]);
	let r = fits.get(key);
	if (!r) {
		if (fits.size > 800) fits.clear();
		fits.set(key, r = work(dots, w, h, text, kids));
	}
	return r;
}
function work(dots, w, h, text, kids) {
	const own = outline(stretch(dots, w / UNIT, h / UNIT)), drawn = (k, dx, dy) => own.map(([x, y]) => [x * k + dx, y * k + dy]);
	if (!kids.length) {
		const at = room(own, text.w, text.h), k = Math.min(60, Math.max(1, 1 / Math.max(at.t, .001))), dx = Math.round(w * (1 - k) / 2), dy = Math.round(h * (1 - k) / 2);
		return {
			k,
			dx,
			dy,
			text: {
				x: at.x * k + dx,
				y: at.y * k + dy
			}
		};
	}
	const all = around$1(kids.flatMap((b) => [[b.x, b.y], [b.x + b.w, b.y + b.h]])), m = {
		x: all.x + all.w / 2,
		y: all.y + all.h / 2
	}, from = contains(own, m.x, m.y) ? m : room(own, all.w, all.h);
	let k = 1, dx = 0, dy = 0, poly = own;
	const grow = (by) => {
		k *= by;
		dx = Math.round(m.x - from.x * k);
		dy = Math.round(m.y - from.y * k);
		poly = drawn(k, dx, dy);
	};
	for (let i = 0; i < 150 && !holds(poly, kids); i++) grow(i ? 1.04 : 1);
	let at = room(poly, text.w, text.h, kids);
	for (let i = 0; i < 40 && text.w && at.t < 1; i++) {
		grow(1.06);
		at = room(poly, text.w, text.h, kids);
	}
	return {
		k,
		dx,
		dy,
		text: at
	};
}
/** How far from (x, y) in a direction the outline is met: the first time, or the last. */
function meet(poly, x, y, dx, dy, last = true) {
	let best = null;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const ax = poly[j][0] - x, ay = poly[j][1] - y, ex = poly[i][0] - poly[j][0], ey = poly[i][1] - poly[j][1], det = ex * dy - ey * dx;
		if (Math.abs(det) < 1e-9) continue;
		const t = (ex * ay - ey * ax) / det, u = (dx * ay - dy * ax) / det;
		if (t < 0 || u < 0 || u > 1) continue;
		if (best === null || (last ? t > best : t < best)) best = t;
	}
	return best;
}
// packages/format/dist/links.js
/** Thicknesses to choose from. Any number between is fine too. */
const LINES$2 = [
	"solid",
	"dashed",
	"dotted"
], 
/** What a theme can say of a link. */
STYLE_KEYS = [
	"color",
	"width",
	"line"
];
/** The directions a link can have, and how JSON spells them. */
const DIRS = {
	"->": "one-way",
	"<->": "two-way",
	"--": "plain"
}, ARROWS = [
	"->",
	"<->",
	"--"
];
const STYLE = [
	"color",
	"width",
	"line",
	"via",
	"angled"
], MOST$1 = 60;
/** At least one end is a place on the canvas, not a block. */
const isLoose = (l) => !l.from || !l.to;
/** Links that say something about two blocks. */
const joining = (links) => links.filter((l) => !isLoose(l));
/** The canvas a loose link lies on: that of the block it is tied to, or its own. */
const canvasOf = (board, l) => l.from || l.to ? rootOf(board, l.from || l.to) : l.on ?? null;
/** Whether a link goes when these blocks do. */
const goesWith = (l, gone) => [
	l.from,
	l.to,
	l.on ?? ""
].some((id) => gone.has(id));
/** How it looks, and nothing else. */
function lookOf(l) {
	return Object.fromEntries(STYLE.filter((k) => l[k] !== void 0).map((k) => [k, l[k]]));
}
const nextLinkId = (links) => {
	let n = links.length + 1;
	while (links.some((l) => l.id === "l" + n)) n++;
	return "l" + n;
};
function bendsAt([a, b], via = []) {
	const dx = b[0] - a[0], dy = b[1] - a[1];
	return via.map(([t, s]) => [a[0] + (dx * t - dy * s) / 1e3, a[1] + (dy * t + dx * s) / 1e3]);
}
/** The line with its bends: each as smooth as it can be, sharp, or pulled into shape by hand. */
function dotsOf(l, frame, p, q) {
	const via = l.via ?? [], at = bendsAt(frame, via), origin = bendsAt(frame, [[0, 0]])[0];
	let dots = [
		p,
		...at,
		q
	].map(([x, y]) => ({
		x,
		y
	}));
	via.forEach((v, i) => {
		if (v.length === 2) {
			if (!l.angled) dots = soften(dots, i + 1);
			return;
		}
		const [a, b] = bendsAt(frame, [v.slice(2, 4), v.slice(4)]).map(([x, y]) => [x - origin[0], y - origin[1]]), d = dots[i + 1];
		if (v[2] || v[3]) d.in = a;
		if (v[4] || v[5]) d.out = b;
		if (d.in && d.out && Math.abs(a[0] * b[1] - a[1] * b[0]) < .03 * Math.hypot(...a) * Math.hypot(...b)) d.soft = true;
	});
	return dots;
}
/** SVG's dash pattern for a line `w` thick, with round ends. */
const dashOf = (line, w) => line === "dashed" ? `${w * 1.6 + 5} ${w * 1.8 + 5}` : line === "dotted" ? `0.1 ${w * 1.6 + 3}` : void 0;
const num$1 = (v, most = 1e6) => v !== null && v !== "" && typeof v !== "boolean" && Number.isFinite(Number(v)) ? Math.max(-most, Math.min(most, Number(v))) : null;
const spot = (p) => {
	const x = num$1(p?.x), y = num$1(p?.y);
	return x === null || y === null ? void 0 : {
		x: Math.round(x),
		y: Math.round(y)
	};
};
/** Colour, thickness and dashes. Even the usual ones are kept: they may be there against a theme. */
function cleanLine(l) {
	const out = {}, color = String(l.color).toLowerCase(), width = num$1(l.width);
	if (isColor(color)) out.color = color;
	if (width && width > 0) out.width = Math.min(60, Math.max(1, Math.round(width * 10) / 10));
	if (LINES$2.includes(l.line)) out.line = l.line;
	return out;
}
/** Unknown data in, without direction and label; null when an end is nowhere. `known`: ids of blocks, and whether each is a subgraph. */
function cleanEnds(l, known) {
	const from = known.has(l.from) ? String(l.from) : "", to = known.has(l.to) ? String(l.to) : "", out = {
		from,
		to
	}, start = from || l.from ? void 0 : spot(l.start), end = to || l.to ? void 0 : spot(l.end);
	if (!from && !start || !to && !end || from && from === to) return null;
	if (start) out.start = start;
	if (end) out.end = end;
	if (!from && !to && l.on != null) {
		if (!known.get(l.on)) return null;
		out.on = String(l.on);
	}
	Object.assign(out, cleanLine(l));
	const via = (Array.isArray(l.via) ? l.via : []).slice(0, MOST$1).map((p) => (Array.isArray(p) && p.length > 5 ? [
		0,
		1,
		2,
		3,
		4,
		5
	] : [0, 1]).map((i) => num$1(p?.[i], 1e5))).filter((p) => p.every((n) => n !== null)).map((p) => p.map(Math.round));
	if (via.length) {
		out.via = via;
		if (l.angled === true) out.angled = true;
	}
	return out;
}
/** One line of text for how a link looks: "blue 7 dashed angled 500,200 in b4", each part left out when there is nothing to say. */
const writeLook = (l) => [
	l.color,
	l.width,
	l.line,
	l.angled && "angled",
	...(l.via ?? []).map((p) => p.join(",")),
	!l.from && !l.to && l.on && "in " + l.on
].filter(Boolean).join(" ");
function readLook(text) {
	const out = {}, [look, on] = text.trim().split(/(?:^|\s+)in\s+(?=[\w-]+$)/);
	if (on) out.on = on;
	for (const t of look.split(/\s+/)) if (/^-?\d+(,-?\d+)+$/.test(t)) (out.via ||= []).push(t.split(",").map(Number));
	else if (/^\d+(\.\d+)?$/.test(t)) out.width = Number(t);
	else if (LINES$2.includes(t)) out.line = t;
	else if (t === "angled") out.angled = true;
	else if (t) out.color = t;
	return out;
}
const writeSpot = (p) => `@${p.x},${p.y}`;
const readSpot = (s) => {
	const m = s.trim().match(/^@(-?\d+),(-?\d+)$/);
	return m ? {
		x: Number(m[1]),
		y: Number(m[2])
	} : void 0;
};
// packages/format/dist/border.js
function cleanBorder(raw) {
	const width = raw?.width == null || raw.width === "" ? NaN : Number(raw.width);
	if (!raw || !Number.isFinite(width) || width < 0) return void 0;
	const color = String(raw.color).toLowerCase(), out = { width: Math.min(20, Math.round(width * 10) / 10) };
	if (isColor(color) && color !== "plain") out.color = color;
	if (raw.line === "dashed" || raw.line === "dotted") out.line = raw.line;
	return out;
}
const sameBorder = (a, b) => a === b || !!a && !!b && a.width === b.width && a.color === b.color && (a.line ?? "solid") === (b.line ?? "solid");
/** "3 blue dashed" */
const writeBorder = (b) => [
	b.width,
	b.color,
	b.line
].filter((x) => x !== void 0).join(" ");
const readBorder = (text) => cleanBorder(readLook(text));
/** SVG's dash pattern, for a line without round ends. */
const borderDash = ({ line, width }) => line === "dotted" ? `${width} ${width}` : line && dashOf(line, width);
// packages/format/dist/words.js
const one = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const fieldName = (s) => one(s).replace(/:/g, "").trim();
/** The same for names that differ only in capitals and the space around them. */
const low = (s) => String(s ?? "").trim().toLowerCase();
// packages/format/dist/dates.js
const bare = (s) => s.normalize("NFD").replace(/[\u0300-\u036f.]/g, "").toLowerCase();
const locale = () => (typeof navigator === "undefined" ? "en" : navigator.language) || "en";
/** Month names in English and in the browser's language, long and short. */
const MONTHS = /* @__PURE__ */ new Map();
for (const lang of ["en", locale()]) for (const month of ["long", "short"]) for (let m = 0; m < 12; m++) MONTHS.set(bare(new Intl.DateTimeFormat(lang, {
	month,
	day: "numeric"
}).formatToParts(new Date(2024, m, 1)).find((p) => p.type === "month").value), m);
MONTHS.set("sept", 8);
function date(year, month, day, minutes = 0) {
	if (month !== void 0 && (month < 0 || month > 11) || day !== void 0 && (day < 1 || day > 31)) return null;
	const d = /* @__PURE__ */ new Date(0);
	d.setUTCFullYear(year, month ?? 0, day ?? 1);
	if (month !== void 0 && d.getUTCMonth() !== month) return null;
	return {
		scale: "date",
		at: d.getTime() + minutes * 6e4,
		year,
		...month === void 0 ? {} : { month }
	};
}
/** Null for what is no point in time. A day without a year is in the year `now`. */
function whenOf(text, now = (/* @__PURE__ */ new Date()).getFullYear()) {
	const t = bare(text.trim()).replace(/,/g, " ").replace(/\b(\d{1,2})(st|nd|rd|th|er)\b/g, "$1").replace(/\s+/g, " ").trim();
	let m = text.trim().match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?)?$/);
	if (m) return date(+m[1], +m[2] - 1, m[3] ? +m[3] : void 0, m[4] ? +m[4] * 60 + +m[5] : 0);
	if (m = text.trim().match(/^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/)) {
		const [a, b] = [+m[1], +m[3]];
		return b > 12 || a <= 12 && locale() === "en-US" ? date(+m[4], a - 1, b) : date(+m[4], b - 1, a);
	}
	if ((m = t.match(/^(?:(\d{1,2}) )?(\p{L}+)(?: (\d{1,2}))?(?: (\d{3,4}))?$/u)) && MONTHS.has(m[2]) && !(m[1] && m[3])) {
		const day = m[1] ?? m[3];
		if (day || m[4]) return date(m[4] ? +m[4] : now, MONTHS.get(m[2]), day ? +day : void 0);
	}
	if (m = t.match(/^(\d{1,5}) ?(bce?|ad|ce)$/)) return date(m[2].startsWith("b") ? 1 - +m[1] : +m[1]);
	if (/^[12]\d{3}$/.test(t)) return date(+t);
	if ((m = t.match(/^(\d{1,2}):(\d{2})$/)) && +m[1] < 25 && +m[2] < 60) return {
		scale: "time",
		at: +m[1] * 60 + +m[2]
	};
	if (m = t.match(/^(\p{L}+) (\d{1,6})$/u)) return {
		scale: m[1],
		at: +m[2]
	};
	return null;
}
// packages/format/dist/totals.js
const SUM = "=sum";
const isSum = (value) => value.toLowerCase() === SUM;
/** The number in "€1,200.50" or "4 h", with what stands around it. Null when there is more to the text than one number. */
function numberIn(text) {
	const m = text.trim().match(/^([^\d.,+-]*)([+-]?\d(?:[\d.,' \u00a0\u202f]*\d)?)(\D*)$/);
	if (!m) return null;
	let s = m[2].replace(/[' \u00a0\u202f]/g, "");
	const comma = s.lastIndexOf(","), dot = s.lastIndexOf(".");
	if (comma >= 0 && dot >= 0) s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
	else if (comma >= 0) s = /^[+-]?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
	else if (s.split(".").length > 2) s = s.replace(/\./g, "");
	const n = Number(s);
	return Number.isFinite(n) ? {
		n,
		pre: m[1],
		post: m[3]
	} : null;
}
/** Every block in another, however deep. */
function inside(board, id) {
	const kids = /* @__PURE__ */ new Map(), out = [];
	for (const b of board.blocks) {
		const g = kids.get(b.parent);
		if (g) g.push(b);
		else kids.set(b.parent, [b]);
	}
	const walk = (p) => {
		for (const b of kids.get(p) ?? []) {
			out.push(b);
			walk(b.id);
		}
	};
	walk(id);
	return out;
}
/** Adds up texts. '' when none has a number, null when they do not count the same thing. */
function add(values) {
	const all = values.map(numberIn).filter((v) => v !== null);
	if (!all.length) return "";
	const unit = (v) => low(v.pre) + "|" + low(v.post), named = all.filter((v) => unit(v) !== "|"), { pre, post } = named[0] ?? all[0];
	if (new Set(named.map(unit)).size > 1) return null;
	return pre + Number(all.reduce((s, v) => s + v.n, 0).toFixed(4)) + post;
}
const valuesIn = (blocks, name) => blocks.flatMap((b) => b.fields.filter((f) => low(f.name) === low(name) && !isSum(f.value)).map((f) => f.value));
/** What a field shows: its value, or its total. */
const shownValue = (board, b, f) => isSum(f.value) ? add(valuesIn(inside(board, b.id), f.name)) ?? "mixed units" : f.value;
const shownFields = (board, b) => b.fields.some((f) => isSum(f.value)) ? b.fields.map((f) => ({
	...f,
	value: shownValue(board, b, f)
})) : b.fields;
/** The total with the rule behind it, for texts that come back: "=sum (1200)". */
const sumOut = (board, b, f) => {
	const v = isSum(f.value) && shownValue(board, b, f).replace(/[()]/g, "");
	return v ? `${SUM} (${v})` : f.value;
};
const sumIn = (value) => /^=sum(?: \([^()]*\))?$/i.test(value) ? SUM : value;
// packages/format/dist/cells.js
const fieldOf = (b, name) => b.fields.find((f) => low(f.name) === low(name));
/** Call it inside an edit. A field the block does not have is added once there is something to put in it. */
function setValue(b, col, v) {
	if (col === "title") b.title = v;
	else if (col === "kind") b.kind = v.replace(/[()]/g, "");
	else {
		const name = col.slice(2), f = fieldOf(b, name);
		if (f) f.value = v;
		else if (v) b.fields.push({
			name,
			value: v
		});
	}
}
/** Sorts in place; what has no value comes last either way. Dates go by time when all of them are dates. */
function sortRows(rows, dir, value) {
	const n = new Intl.Collator(void 0, {
		numeric: true,
		sensitivity: "base"
	}), v = new Map(rows.map((r) => [r, value(r)]));
	const when = new Map([...v].filter(([, t]) => t).map(([r, t]) => [r, whenOf(t)])), dates = when.size > 0 && new Set([...when.values()].map((w) => w?.scale)).size === 1 && ![...when.values()].includes(null);
	return rows.sort((a, b) => +!v.get(a) - +!v.get(b) || dir * (dates && v.get(a) ? when.get(a).at - when.get(b).at : n.compare(v.get(a), v.get(b))));
}
// packages/format/dist/looks.js
const LOOKS$1 = [
	["card", "Card"],
	["portrait", "Portrait"],
	["label", "Label"]
];
const isLook = (v) => LOOKS$1.some(([k]) => k === v);
const kindKey = (kind) => (typeof kind === "string" ? kind : "").replace(/[()]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
/** The theme of a board's project. projects.ts fills this in, because layout may not read storage itself. */
let ofProject = () => void 0;
const themeOfProject = (id) => ofProject(id);
/** The look of each kind on a board. */
function kindLooks(board) {
	const by = /* @__PURE__ */ new Map();
	for (const p of [...board.id && ofProject(board.id)?.kinds || [], ...board.kinds ?? []]) if (p.look) by.set(kindKey(p.name), p.look);
	return (kind) => by.size && by.get(kindKey(kind)) || "card";
}
/** Which kinds are written on their cards. */
function kindTags(board) {
	const by = /* @__PURE__ */ new Map();
	for (const p of [...board.id && ofProject(board.id)?.kinds || [], ...board.kinds ?? []]) if (p.tag !== void 0) by.set(kindKey(p.name), p.tag);
	return (kind) => by.size > 0 && by.get(kindKey(kind)) || false;
}
const BORN = /^(born|birth|birth ?date|date of birth|né|née|naissance)$/i, DIED = /^(died|death|death ?date|date of death|mort|morte|décès|décédée?)$/i;
const isLife = (f) => BORN.test(f.name) || DIED.test(f.name);
/** "1820 – 1890" from the fields that hold the dates of a life, or ''. A full date is shortened to its year. */
function lifeOf(fields) {
	const at = (is) => {
		const v = fields.find((f) => is.test(f.name))?.value.trim() ?? "";
		return /^\d{1,4}[-/. ]\d{1,2}[-/. ]\d{1,4}$/.test(v) && v.match(/\d{4}/)?.[0] || v;
	}, [from, to] = [at(BORN), at(DIED)];
	return from || to ? `${from} – ${to}`.trim() : "";
}
// packages/format/dist/livelist.js
/** The other boards of a board's project. projects.ts fills this in, because layout may not read storage itself. */
let nearby = () => [];
let reading = false;
/** A board that is read for a list may hold lists itself; those do not read any further. */
function others(id) {
	if (reading) return [];
	reading = true;
	try {
		return nearby(id);
	} finally {
		reading = false;
	}
}
/** All a list may choose from, whatever its rule says of kinds and fields. */
function poolOf(board, id, from) {
	const all = board.source ?? board, up = from === "inside" ? id : from === "around" ? find(all, id)?.parent : null;
	return (from === "project" && all.id ? [all, ...others(all.id)] : [all]).flatMap((on) => (up ? inside(on, up) : on.blocks).filter((b) => !(on === all && b.id === id)).map((b) => ({
		board: on,
		b
	})));
}
/** The blocks on a list, in its order. */
function listed(board, { id, list }) {
	if (!list) return [];
	const { from, kind, where = [], show, group, sort } = list, either = /* @__PURE__ */ new Map(), rest = where.filter((c) => {
		if (c.not || !c.value) return true;
		either.set(low(c.field), (either.get(low(c.field)) ?? /* @__PURE__ */ new Set()).add(low(c.value)));
		return false;
	});
	const says = (on, b, name) => {
		const f = fieldOf(b, name);
		return f ? shownValue(on, b, f).trim() : "";
	};
	const fits = (on, b) => (!kind || kindKey(b.kind) === kindKey(kind)) && [...either].every(([field, values]) => values.has(low(says(on, b, field)))) && rest.every(({ field, value, not }) => {
		const got = says(on, b, field);
		return (value ? low(got) === low(value) : !!got) !== !!not;
	});
	const out = poolOf(board, id, from).filter((x) => fits(x.board, x.b)).map(({ board: on, b }) => {
		const title = one(b.title) || "Untitled";
		return {
			board: on,
			b,
			value: show ? one(says(on, b, show)) : "",
			group: group ? one(says(on, b, group)) : "",
			ref: {
				board: on.id ?? "",
				block: b.id,
				title
			}
		};
	});
	return sort ? sortRows(out, 1, (x) => sort === "name" ? x.ref.title : x.value) : out;
}
/** The entries of a list by group, in the order in which groups first come up; those without one last. */
function grouped(all) {
	const by = /* @__PURE__ */ new Map();
	for (const x of all) {
		const g = by.get(low(x.group));
		if (g) g.entries.push(x);
		else by.set(low(x.group), {
			name: x.group,
			entries: [x]
		});
	}
	return [...by.values()].sort((a, b) => +!a.name - +!b.name);
}
/** What stands above a group. */
const groupName = ({ group }, name) => name || `No ${group}`;
const PLACES = [
	"inside",
	"around",
	"project"
];
const text$1 = (v) => typeof v === "string" || typeof v === "number" ? one(v) : "";
/** Unknown data in, a rule out. A rule from before there could be several conditions has one beside the rest. */
function cleanList(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const [kind, show, group] = [
		raw.kind,
		raw.show,
		raw.group
	].map(text$1), where = (Array.isArray(raw.where) ? raw.where : [raw]).flatMap((c) => {
		const [field, value] = [c?.field, c?.value].map(text$1);
		return field ? [{
			field,
			...value && { value },
			...c.not === true && { not: true }
		}] : [];
	});
	return {
		...PLACES.includes(raw.from) && { from: raw.from },
		...kind && { kind },
		...where.length && { where },
		...show && { show },
		...group && { group },
		...(raw.sort === "name" || raw.sort === "shown" && show) && { sort: raw.sort }
	};
}
/** A rule in one line: `project kind "quest" where "status" is not "done" and "owner" is show "owner" sort name`. */
function writeList({ from, kind, where, show, group, sort }) {
	const q = JSON.stringify, all = where?.map(({ field, value, not }) => `${q(field)} is${not ? " not" : ""}${value ? " " + q(value) : ""}`);
	return [
		from,
		kind && `kind ${q(kind)}`,
		all?.length && `where ${all.join(" and ")}`,
		show && `show ${q(show)}`,
		group && `group ${q(group)}`,
		sort && `sort ${sort}`
	].filter(Boolean).join(" ");
}
function readList(line) {
	const said = [], rule = line.replace(/"((?:[^"\\]|\\.)*)"/g, (all) => {
		try {
			return `#${said.push(JSON.parse(all)) - 1}`;
		} catch {
			return "";
		}
	}), after = (word) => said[Number(rule.match(new RegExp(`\\b${word} #(\\d+)`))?.[1])];
	return {
		from: rule.match(/\b(inside|around|project)\b/)?.[1],
		kind: after("kind"),
		where: [...rule.matchAll(/#(\d+) is\b( not\b)?(?: #(\d+))?/g)].map(([, field, not, value]) => ({
			field: said[Number(field)],
			value: value && said[Number(value)],
			not: !!not
		})),
		show: after("show"),
		group: after("group"),
		sort: rule.match(/\bsort (name|shown)\b/)?.[1]
	};
}
/** How one entry reads in a text. */
const entry = (board, { board: on, ref, value }) => ref.title + (on === (board.source ?? board) ? "" : ` (${on.name})`) + (value ? `: ${value}` : "");
// packages/format/dist/refs.js
/** The board a text is about. Texts carry no board id, so a ref to their own board says this until it has a home. */
const HERE = "this";
const line = (s) => s.replace(/\s+/g, " ").trim() || "Untitled", isId = (s) => typeof s === "string" && /^[\w-]+$/.test(s);
const keyOf = (r) => r.board + "/" + (r.block ?? "");
/** The name to remember a target by, or undefined when the block is not there. */
function titleOf(board, block) {
	if (!block) return line(board.name);
	const b = find(board, block);
	return b && `${line(board.name)} / ${line(b.title)}`;
}
function cleanRefs(list) {
	const seen = /* @__PURE__ */ new Set(), out = [];
	for (const r of Array.isArray(list) ? list : []) {
		if (!isId(r?.board) || r.block != null && !isId(r.block) || seen.has(keyOf(r))) continue;
		seen.add(keyOf(r));
		const title = typeof r.title === "string" ? line(r.title) : "Untitled";
		out.push({
			board: r.board,
			...r.block != null ? { block: r.block } : {},
			title
		});
	}
	return out;
}
function setRefs(b, refs) {
	b.refs = cleanRefs(refs);
	if (!b.refs.length) delete b.refs;
}
/** Turns the refs of blocks that were just put on `board`: `to` names the new target, or nothing to leave a ref alone. */
function repoint(board, blocks, to) {
	for (const b of blocks) {
		if (!b.refs) continue;
		setRefs(b, b.refs.map((r) => {
			const t = to(r);
			return t ? {
				...t,
				title: t.board === board.id && titleOf(board, t.block) || t.title || r.title
			} : r;
		}));
	}
}
/** Refs as an exported text gives them: those to what is in the text itself name no board. */
const refsOut = (board, b) => (b.refs ?? []).map((r) => {
	if (r.board !== board.id || (r.block ? !find(board, r.block) : board.partOf)) return r;
	return {
		...r,
		board: HERE,
		title: titleOf({
			...board,
			name: board.partOf ?? board.name
		}, r.block)
	};
});
/** What a ref leads to now, or null when it is gone. */
function targetOf(boards, r) {
	const board = boards.find((x) => x.id === r.board), b = board && r.block ? find(board, r.block) : void 0;
	return board && (b || !r.block) ? {
		board,
		b
	} : null;
}
// packages/format/dist/kinds.js
const nameOf = (kind) => (typeof kind === "string" ? kind : "").replace(/[()]/g, "").replace(/\s+/g, " ").trim();
const says$1 = (p) => p.fields.length > 0 || !!p.color || styles(p);
/** It says how its blocks are drawn. */
const styles = (p) => !!(p.linked || p.look || p.border || p.tag !== void 0);
/** Unknown data in, patterns out. The first of two for the same kind wins. */
function cleanKinds(list) {
	const out = [];
	for (const k of Array.isArray(list) ? list : []) {
		const name = nameOf(k?.name), fields = /* @__PURE__ */ new Map(), color = String(k?.color).toLowerCase();
		if (!name || patternOf({ kinds: out }, name)) continue;
		for (const f of Array.isArray(k.fields) ? k.fields : []) {
			const n = typeof f === "string" ? fieldName(f) : "";
			if (n && !fields.has(n.toLowerCase())) fields.set(n.toLowerCase(), n);
		}
		const p = {
			name,
			fields: [...fields.values()]
		};
		if (isColor(color)) p.color = color;
		if (p.color && k.linked === true) p.linked = true;
		if (isLook(k.look)) p.look = k.look;
		const border = cleanBorder(k.border);
		if (border) p.border = border;
		if (typeof k.tag === "boolean") p.tag = k.tag;
		if (says$1(p)) out.push(p);
	}
	return out;
}
const patternOf = (board, kind) => kindKey(kind) ? board.kinds?.find((p) => kindKey(p.name) === kindKey(kind)) : void 0;
/** Whether `p` already says all that `q` does. A colour left out says nothing. */
const covers = (p, q) => p.fields.map(kindKey).join("\n") === q.fields.map(kindKey).join("\n") && (!q.color || q.color === p.color && !q.linked === !p.linked) && (!q.look || q.look === p.look) && (!q.border || sameBorder(q.border, p.border)) && (q.tag === void 0 || q.tag === p.tag);
function setPattern(board, p) {
	const old = patternOf(board, p.name);
	board.kinds = old ? board.kinds.map((k) => k === old ? p : k) : [...board.kinds ?? [], p];
}
const labelOf$1 = (s) => (typeof s === "string" ? s : "").replace(/\s+/g, " ").trim();
const tells = ({ name: _, ...s }) => Object.keys(s).length > 0;
const styleOf = (board, label) => kindKey(label) ? board.linkStyles?.find((s) => kindKey(s.name) === kindKey(label)) : void 0;
function cleanLinkStyles(list) {
	const out = [];
	for (const s of Array.isArray(list) ? list : []) {
		const it = {
			name: labelOf$1(s?.name),
			...s ? cleanLine(s) : {}
		};
		if (kindKey(it.name) && tells(it) && !styleOf({ linkStyles: out }, it.name)) out.push(it);
	}
	return out;
}
/** What is undefined goes; a style that says nothing any more goes as a whole. */
function styleLink(board, label, set) {
	const old = styleOf(board, label), it = {
		...old ?? { name: labelOf$1(label) },
		...set
	};
	for (const k of [
		"color",
		"width",
		"line"
	]) if (it[k] === void 0) delete it[k];
	const list = board.linkStyles ?? [], next = old ? list.map((s) => s === old ? it : s) : [...list, it], left = tells(it) ? next : next.filter((s) => s !== it);
	if (left.length) board.linkStyles = left;
	else delete board.linkStyles;
}
/** Gives a block what its kind starts with. One that has fields is left as it is. */
function followKind(board, b) {
	const p = patternOf(board, b.kind);
	if (!p || b.fields.length) return;
	b.fields = p.fields.map((name) => ({
		name,
		value: ""
	}));
	if (p.color && !p.linked) b.color = p.color;
}
const LINE = /^fields of ((?:\\.|[^:\\])+):(.*)$/i, plain$1 = (s) => s.replace(/\\(.)/g, "$1").trim();
const writePattern = (p, look) => [
	`Fields of ${p.name.replace(/[\\:]/g, "\\$&")}:`,
	p.fields.map((f) => f.replace(/[\\,{[]/g, "\\$&")).join(", "),
	look && p.color && `{${p.linked ? "all " : ""}${p.color}}`,
	look && p.look && `[${p.look}]`,
	look && p.border && `[border ${writeBorder(p.border)}]`,
	look && p.tag !== void 0 && `[kind ${p.tag ? "shown" : "hidden"}]`
].filter(Boolean).join(" ");
function readPattern(line) {
	const m = line.match(LINE);
	if (!m) return null;
	const [, list, all, color, look, border, tag] = m[2].match(/^(.*?)(?:\s\{(all )?(#?\w+)\})?(?:\s\[(\w+)\])?(?:\s\[border ([^\]]+)\])?(?:\s\[kind (shown|hidden)\])?\s*$/);
	return {
		name: plain$1(m[1]),
		fields: (list.match(/(?:\\.|[^,\\])+/g) ?? []).map(plain$1),
		color,
		linked: all ? true : void 0,
		look: isLook(look) ? look : void 0,
		border: border ? readBorder(border) : void 0,
		tag: tag ? tag === "shown" : void 0
	};
}
const writeLinkStyle = ({ name, color, width, line }) => `Links called ${name.replace(/[\\:]/g, "\\$&")}: ${[
	color,
	width,
	line
].filter(Boolean).join(" ")}`;
function readLinkStyle(text) {
	const m = text.match(/^links called ((?:\\.|[^:\\])+):(.*)$/i);
	return m && {
		...readLook(m[2]),
		name: plain$1(m[1])
	};
}
// packages/format/dist/picture.js
/** Where pictures are, seen from a file that names them. */
const PICTURES = "pictures";
const isPictureId = (v) => typeof v === "string" && /^[a-z0-9]{8,40}$/.test(v);
/** As an image, so that whatever shows Markdown shows it too. */
const writePicture = (id) => `![](${PICTURES}/${id}.jpg)`;
const readPicture = (line) => line.match(/^\s*!\[[^\]]*\]\((?:\.\/)?pictures\/([a-z0-9]{8,40})\.(?:jpe?g|png|webp)\)\s*$/)?.[1];
/** Whether whoever wrote a text knew of pictures. If not, it says nothing by naming none. */
const knowsPictures = (text) => text.trimStart().startsWith("{") || text.includes("![]()");
// packages/format/dist/clean.js
const num = (v) => Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.round(Math.max(-1e6, Math.min(1e6, Number(v)))) : void 0;
const DETAILS = [
	"names",
	"summary",
	"full"
], STRUCTURES = [
	"free",
	"tree",
	"flow",
	"states"
];
function cleanFields(list) {
	const seen = /* @__PURE__ */ new Set(), out = [];
	for (const f of Array.isArray(list) ? list : []) {
		const name = fieldName(f?.name), key = name.toLowerCase();
		if (!name || seen.has(key)) continue;
		seen.add(key);
		out.push({
			name,
			value: sumIn(one(f.value))
		});
	}
	return out;
}
function clean(raw) {
	const ids = /* @__PURE__ */ new Set(), blocks = [], links = [];
	for (const r of Array.isArray(raw?.blocks) ? raw.blocks : []) {
		const id = String(r?.id ?? "");
		if (!/^[\w-]+$/.test(id) || ids.has(id)) continue;
		ids.add(id);
		const b = {
			id,
			title: one(r.title),
			kind: one(r.kind).replace(/[()]/g, ""),
			note: String(r.note ?? ""),
			detail: String(r.detail ?? ""),
			fields: cleanFields(r.fields),
			color: isColor(String(r.color).toLowerCase()) ? String(r.color).toLowerCase() : "plain",
			parent: r.parent == null ? null : String(r.parent),
			x: num(r.x),
			y: num(r.y),
			open: r.open !== false
		};
		if (r.graph === true) b.graph = true;
		if (r.full === true) b.full = true;
		const w = num(r.w) ?? 0, h = num(r.h) ?? 0;
		if (w > 0) b.w = w;
		const refs = cleanRefs(r.refs);
		if (refs.length) b.refs = refs;
		if (h > 0) b.h = h;
		const shape = cleanShape(r.shape), [ax, ay, aw] = [
			"x",
			"y",
			"w"
		].map((k) => num(r.area?.[k]));
		if (shape) b.shape = shape;
		if (shape && ax != null && ay != null && aw) b.area = {
			x: ax,
			y: ay,
			w: Math.max(80, aw)
		};
		if (r.ownColor === true) b.ownColor = true;
		if (isLook(r.look)) b.look = r.look;
		const border = cleanBorder(r.border);
		if (border) b.border = border;
		if (isPictureId(r.picture)) b.picture = r.picture;
		const list = cleanList(r.list);
		if (list) b.list = list;
		if (r.entrance === true) b.entrance = true;
		blocks.push(b);
	}
	const by = new Map(blocks.map((b) => [b.id, b]));
	for (const b of blocks) {
		if (!by.has(b.parent ?? "")) b.parent = null;
		const seen = /* @__PURE__ */ new Set([b.id]);
		for (let p = by.get(b.parent ?? ""); p; p = by.get(p.parent ?? "")) {
			if (seen.has(p.id)) {
				b.parent = null;
				break;
			}
			seen.add(p.id);
		}
	}
	let n = 0;
	const known = new Map(blocks.map((b) => [b.id, !!b.graph]));
	for (const l of Array.isArray(raw?.links) ? raw.links : []) {
		const ends = l && cleanEnds(l, known);
		if (ends) links.push({
			id: "l" + ++n,
			...ends,
			dir: ARROWS.includes(l.dir) ? l.dir : "->",
			label: one(l.label)
		});
	}
	const kinds = cleanKinds(raw?.kinds), linkStyles = cleanLinkStyles(raw?.linkStyles);
	return {
		structure: STRUCTURES.includes(raw?.structure) ? raw.structure : "free",
		detail: DETAILS.includes(raw?.detail) ? raw.detail : "summary",
		name: one(raw?.name) || "Untitled board",
		blocks,
		links,
		inbox: (Array.isArray(raw?.inbox) ? raw.inbox : []).filter((t) => typeof t === "string").map(one).filter(Boolean),
		...kinds.length ? { kinds } : {},
		...linkStyles.length ? { linkStyles } : {}
	};
}
// packages/format/dist/csv.js
const cell = (v) => {
	let s = String(v ?? "");
	if (/^\s*[=+\-@]|^[\t\r]/.test(s) && !/^[-+]?\d+([.,]\d+)?%?$/.test(s)) s = "'" + s;
	return /[",;\n\r\t]|^\s|\s$/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s;
};
const csv = (rows) => rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
function toBlocksCSV(board, { hidden = true } = {}) {
	const by = new Map(board.blocks.map((b) => [b.id, b])), names = /* @__PURE__ */ new Map(), more = hidden && board.blocks.some((b) => b.detail), refs = board.blocks.some((b) => b.refs);
	for (const b of board.blocks) for (const f of b.fields || []) if (!names.has(f.name.toLowerCase())) names.set(f.name.toLowerCase(), f.name);
	const fixed = [
		...[
			"id",
			"title",
			"kind",
			"parent",
			"path",
			"note"
		],
		...more ? ["hidden note"] : [],
		...refs ? ["points to"] : []
	];
	const path = (b) => {
		const p = [];
		for (let x = by.get(b.parent ?? ""); x; x = by.get(x.parent ?? "")) p.unshift(one(x.title) || "Untitled");
		return p.join(" / ");
	};
	return csv([[...fixed, ...[...names].map(([k, n]) => fixed.includes(k) ? `${n} (field)` : n)], ...board.blocks.map((b) => {
		const mine = new Map((b.fields || []).map((f) => [f.name.toLowerCase(), shownValue(board, b, f)]));
		return [
			b.id,
			b.title,
			b.kind,
			b.parent,
			path(b),
			b.note,
			...more ? [b.detail] : [],
			...refs ? [refsOut(board, b).map((r) => r.title).join("; ")] : [],
			...[...names.keys()].map((k) => mine.get(k))
		];
	})]);
}
function toLinksCSV(board) {
	const by = new Map(board.blocks.map((b) => [b.id, b.title]));
	for (const l of board.outside || []) by.set(l.other, l.title);
	return csv([[
		"from",
		"from title",
		"type",
		"to",
		"to title",
		"direction"
	], ...[...joining(board.links), ...board.outside || []].map((l) => [
		l.from,
		by.get(l.from),
		l.label,
		l.to,
		by.get(l.to),
		DIRS[l.dir]
	])]);
}
// packages/format/dist/theme.js
/** What holds on a board: its own theme over that of its project. */
function rulesOf(board) {
	const colors = /* @__PURE__ */ new Map(), looks = /* @__PURE__ */ new Map(), borders = /* @__PURE__ */ new Map(), tags = /* @__PURE__ */ new Map(), links = /* @__PURE__ */ new Map();
	for (const t of [board.id ? themeOfProject(board.id) : void 0, board]) {
		for (const p of t?.kinds ?? []) {
			if (p.linked && p.color) colors.set(kindKey(p.name), p.color);
			if (p.look) looks.set(kindKey(p.name), p.look);
			if (p.border) borders.set(kindKey(p.name), p.border);
			if (p.tag !== void 0) tags.set(kindKey(p.name), p.tag);
		}
		for (const s of t?.linkStyles ?? []) links.set(kindKey(s.name), {
			...links.get(kindKey(s.name)),
			...s
		});
	}
	return {
		color: (kind) => colors.size ? colors.get(kindKey(kind)) : void 0,
		look: (kind) => looks.size ? looks.get(kindKey(kind)) : void 0,
		border: (kind) => borders.size ? borders.get(kindKey(kind)) : void 0,
		tag: (kind) => tags.size ? tags.get(kindKey(kind)) : void 0,
		link: (label) => links.size && links.get(kindKey(label)) || {}
	};
}
/** Whether a block takes its colour from the theme. */
const follows = (rules, b) => !b.ownColor && rules.color(b.kind) !== void 0;
/** What a link is drawn with. Undefined is as usual. */
function linkLook(rules, l) {
	const s = rules.link(l.label), color = l.color ?? s.color, width = l.width ?? s.width, line = l.line ?? s.line;
	return {
		color: color === "plain" ? void 0 : color,
		width: width === 3 ? void 0 : width,
		line: line === "solid" ? void 0 : line
	};
}
const blocks = /* @__PURE__ */ new WeakMap(), links = /* @__PURE__ */ new WeakMap();
/** The board with every colour and line as it is drawn. The same block or link gives the same copy, so only what changed is drawn again. */
function themed(board) {
	const rules = rulesOf(board);
	let same = true;
	const paint = (b) => {
		const color = !b.ownColor && rules.color(b.kind) || b.color, says = b.border ?? rules.border(b.kind), border = says?.width ? says : void 0;
		if (color === b.color && border === b.border) return b;
		same = false;
		const old = blocks.get(b);
		if (old?.color === color && sameBorder(old.border, border)) return old;
		const it = {
			...b,
			color,
			border
		};
		if (!border) delete it.border;
		blocks.set(b, it);
		return it;
	};
	const line = (l) => {
		const look = linkLook(rules, l);
		if (STYLE_KEYS.every((k) => look[k] === l[k])) return l;
		same = false;
		const old = links.get(l);
		if (old && STYLE_KEYS.every((k) => look[k] === old[k])) return old;
		const it = {
			...l,
			...look
		};
		for (const k of STYLE_KEYS) if (it[k] === void 0) delete it[k];
		links.set(l, it);
		return it;
	};
	const drawn = {
		...board,
		blocks: board.blocks.map(paint),
		links: board.links.map(line)
	};
	return same ? board : drawn;
}
/** The board with its theme worked into every block and link, for a text that goes without the theme. */
function flat(board) {
	const rules = rulesOf(board), it = { ...themed(board) };
	it.blocks = it.blocks.map((b) => {
		const look = b.look ?? rules.look(b.kind), { look: _, ...rest } = b;
		return look && look !== "card" ? {
			...rest,
			look
		} : rest;
	});
	const kinds = it.kinds?.filter((p) => p.fields.length).map(({ name, fields }) => ({
		name,
		fields
	}));
	delete it.linkStyles;
	if (kinds?.length) it.kinds = kinds;
	else delete it.kinds;
	return it;
}
// packages/format/dist/json.js
function toJSON(whole, { layout = true, hidden = true, theme = layout } = {}) {
	const board = theme || !layout ? whole : flat(whole), rules = rulesOf(board === whole ? board : {}), known = (board.kinds ?? []).filter((p) => theme || p.fields.length || !styles(p));
	const link = (l) => ({
		from: l.from || null,
		to: l.to || null,
		type: l.label,
		direction: DIRS[l.dir]
	}), links = layout ? board.links : joining(board.links), looks = links.flatMap((l, i) => {
		const { start, end, on } = l, o = {
			...lookOf(l),
			...start && { start },
			...end && { end },
			...on && { on }
		};
		return Object.keys(o).length ? [[i, o]] : [];
	});
	const doc = {
		format: "mindmapper",
		version: 2,
		about: "blocks: nested through parent (a block id, or null at the top). fields: data of the block. subgraph: its contents have their own canvas. links: type is the relation, direction is one-way (from -> to), two-way or plain. inbox: ideas not placed yet." + (known.length ? " kinds: the fields a new block of that kind starts with." : "") + (theme && known.some(styles) ? " A kind that is linked gives its color to every block of it, and its look and border say how they are drawn; tag says whether cards show the kind." : "") + (theme && board.linkStyles?.length ? " linkStyles: how links of a type look." : "") + (layout && links.some(isLoose) ? " A link with a null end only points there on the drawing." : "") + (layout ? " layout: only how the board looks, keyed by block id; x and y are pixels from the parent." : "") + (board.blocks.some((b) => b.refs) ? ` refs: other boards, or blocks on them, that a block points to; board "${HERE}" is this one.` : "") + (board.blocks.some((b) => b.list) ? " list: the rule of a list that updates itself, and listed: the blocks it finds now." : "") + (board.blocks.some((b) => b.entrance) ? " entrance: where to start in the subgraph around it." : ""),
		name: board.name,
		...board.partOf ? { partOf: board.partOf } : {},
		structure: board.structure || "free",
		...known.length ? { kinds: known.map(({ name, fields, color, linked, look, border, tag }) => ({
			name,
			fields,
			...theme && color ? {
				color,
				...linked ? { linked } : {}
			} : {},
			...theme && look ? { look } : {},
			...theme && border ? { border } : {},
			...theme && tag !== void 0 ? { tag } : {}
		})) } : {},
		...theme && board.linkStyles?.length ? { linkStyles: board.linkStyles } : {},
		blocks: board.blocks.map((b) => {
			const fs = b.fields || [], o = {
				id: b.id,
				title: b.title,
				kind: b.kind,
				parent: b.parent || null,
				fields: Object.fromEntries(fs.map((f) => [f.name, sumOut(board, b, f)]))
			};
			if (fs.some((f) => /^\d+$/.test(f.name))) o.fieldOrder = fs.map((f) => f.name);
			o.note = b.note;
			if (hidden && b.detail) o.hiddenNote = b.detail;
			if (b.graph) o.subgraph = true;
			if (b.refs) o.refs = refsOut(board, b);
			if (b.entrance) o.entrance = true;
			if (b.list) {
				o.list = b.list;
				o.listed = listed(board, b).map(({ board: on, ref, value, group }) => ({
					...on === (board.source ?? board) ? { id: ref.block } : { board: on.name },
					title: ref.title,
					...value ? { [b.list.show]: value } : {},
					...group ? { [b.list.group]: group } : {}
				}));
			}
			return o;
		}),
		links: links.map(link),
		inbox: board.inbox || []
	};
	if (board.outside?.length) doc.outsideLinks = board.outside.map((l) => ({
		...link(l),
		otherTitle: l.title
	}));
	if (layout) doc.layout = {
		detail: board.detail || "summary",
		blocks: Object.fromEntries(board.blocks.map((b) => [b.id, {
			x: b.x,
			y: b.y,
			...b.w ? { width: b.w } : {},
			...b.h ? { height: b.h } : {},
			...follows(rules, b) ? {} : { color: b.color || "plain" },
			...b.ownColor ? { ownColor: true } : {},
			...b.open === false ? { folded: true } : {},
			...b.full ? { full: true } : {},
			...b.shape ? { shape: writeShape(b.shape) } : {},
			...b.area ? { area: b.area } : {},
			...b.look ? { look: b.look } : {},
			...b.border ? { border: b.border } : {},
			...b.picture ? { picture: b.picture } : {}
		}])),
		...looks.length ? { links: Object.fromEntries(looks) } : {}
	};
	return JSON.stringify(doc, null, 2);
}
function fromJSON(raw) {
	const own = (o, k) => o && typeof o === "object" && Object.hasOwn(o, k) ? o[k] : void 0, given = /* @__PURE__ */ new Map(), looks = own(raw?.layout, "blocks"), drawn = own(raw?.layout, "links");
	const blocks = (Array.isArray(raw?.blocks) ? raw.blocks : []).filter((r) => r && typeof r === "object").map((r) => {
		const l = own(looks, String(r.id)) || {}, b = { ...r }, f = r.fields;
		if (f && typeof f === "object" && !Array.isArray(f)) b.fields = [.../* @__PURE__ */ new Set([...Array.isArray(r.fieldOrder) ? r.fieldOrder.map(String) : [], ...Object.keys(f)])].filter((k) => Object.hasOwn(f, k)).map((k) => ({
			name: k,
			value: f[k] !== null && typeof f[k] === "object" ? JSON.stringify(f[k]) : f[k]
		}));
		b.detail = r.detail ?? r.hiddenNote;
		b.graph = r.graph === true || r.subgraph === true;
		if (Array.isArray(r.refs) && raw.id != null) b.refs = r.refs.map((x) => x?.board === raw.id ? {
			...x,
			board: HERE
		} : x);
		for (const [to, from] of [
			["x", "x"],
			["y", "y"],
			["w", "width"],
			["h", "height"],
			["color", "color"],
			["ownColor", "ownColor"],
			["full", "full"],
			["shape", "shape"],
			["area", "area"],
			["look", "look"],
			["border", "border"],
			["picture", "picture"]
		]) b[to] ??= l[from];
		if (l.folded === true) b.open = false;
		given.set(String(r.id), {
			id: true,
			color: b.color != null,
			pos: b.x != null && b.y != null,
			size: b.w != null || b.h != null
		});
		return b;
	});
	const links = (Array.isArray(raw?.links) ? raw.links : []).filter(Boolean).map((l, i) => ({
		...l,
		...own(drawn, String(i)),
		from: String(l.from ?? ""),
		to: String(l.to ?? ""),
		label: l.label ?? l.type,
		dir: l.dir ?? ARROWS.find((k) => DIRS[k] === l.direction)
	}));
	return {
		...clean({
			...raw,
			blocks,
			links,
			detail: raw?.detail ?? own(raw?.layout, "detail")
		}),
		given,
		hasStructure: raw?.structure != null,
		isPart: raw?.partOf != null
	};
}
// packages/format/dist/markdown.js
const TAIL = /^(.*?)(?: \(([^()]*)\))?(?: \{(#?\w+)\})?(?: @(-?\d+),(-?\d+))?(?: =(\d+)x(\d+))?( \[closed\])?( \[full\])?( \[subgraph\])?( \[entrance\])?$/;
const GUIDE = `Write or edit a plan in this Markdown format so I can import it into Mindmapper:

# Name of the plan
Structure: flow

## Blocks
- [b1] Title (kind)
  status: in progress
  owner: Sam
  > A note about this block. Repeat ">" for more lines.
  >> A hidden note, shown only when the card is opened.
  - [b2] A block inside b1 (kind)
- [b3] Name of a whole graph (kind) [subgraph]
  - [b4] A block on that graph's own canvas

## Links
- b1 -> b2: one-way relation
- b2 -- b3: plain connection
- b3 <-> b4: two-way relation

## Inbox
- An idea that has no place on the plan yet

Rules:
- Indent 2 spaces to put a block inside another. Every block has a unique id.
- When you edit a plan I gave you, keep the ids of existing blocks, give new blocks new ids, and return the whole plan.
- Data goes in "name: value" lines under the block, one per line, before its notes. Use the same field names for blocks of the same kind.
- A field value of =sum adds up that field from the blocks inside. The number after it in brackets is worked out by the app.
- Structure is free, tree, flow or states. Leave the line out if unsure.
- A line such as =list kind "task" where "status" is not "done" and "place" is "Oslo" show "owner" group "status" sort name makes a block list others by itself. Every part after =list is optional. The "= " lines under it are what it finds: the app writes them, so leave them out or as they are.
- Add [subgraph] at the end of a line when its contents deserve their own canvas; links may cross levels. [entrance] after that marks a block to start from in the subgraph it is in.
- Kind, fields, notes and link labels are optional. A colour can follow the kind: ${COLORS.map((c) => `{${c}}`).join(" ")} or a hex such as {#2f6f4e}.
- A line starting with => points to another board of mine. Keep it exactly as it is, under the same block, and do not add new ones.
- Do not write positions: the app arranges the blocks.
Reply with the Markdown only.`;
const kidMap = (board) => {
	const m = /* @__PURE__ */ new Map();
	for (const b of board.blocks) {
		const p = b.parent || null;
		const g = m.get(p);
		if (g) g.push(b);
		else m.set(p, [b]);
	}
	return (id) => m.get(id || null) || [];
};
function toMarkdown(whole, { layout = false, hidden = true, theme = layout, pictures = false } = {}) {
	const board = theme || !layout ? whole : flat(whole), rules = rulesOf(board === whole ? board : {}), lines = theme && board.linkStyles || [];
	const has = (f) => board.blocks.some(f), links = layout ? board.links : joining(board.links), dirs = new Set(links.map((l) => l.dir)), help = ["- [id] title (kind)" + (layout ? " {colour} @x,y =WxH" : "")];
	if (has((b) => b.parent)) help.push("an indented block is inside the one above it");
	if (has((b) => b.fields?.length)) help.push("\"name: value\" lines are fields of the block");
	if (board.kinds?.length) help.push("\"Fields of\" a kind are what a new block of that kind starts with");
	if (theme && board.kinds?.some(styles)) help.push("{all colour}, [look], [border width colour line] and [kind shown] there are how every block of the kind looks");
	if (lines.length) help.push("\"Links called\" a label are how links with that label look");
	if (has((b) => b.note)) help.push("> is a note");
	if (hidden && has((b) => b.detail)) help.push(">> is a hidden note, shown only when the card is opened");
	if (has((b) => b.refs)) help.push(`=> points to a board or a board/block (${HERE} is this board): keep these lines as they are`);
	if (has((b) => b.graph)) help.push("[subgraph] marks a block whose contents have their own canvas");
	if (has((b) => b.entrance)) help.push("[entrance] marks where to start in the subgraph around it");
	if (has((b) => b.list)) help.push("=list is a rule for a list that updates itself, and \"= \" lines are what it finds now");
	if (dirs.size) help.push("links: " + ARROWS.filter((d) => dirs.has(d)).map((d) => `${d} ${DIRS[d]}`).join(", "));
	if (board.inbox?.length) help.push("Inbox lists ideas not placed yet");
	if (layout) help.push("x grows right and y down, in pixels from the parent");
	if (layout && links.some((l) => writeLook(l) || isLoose(l))) help.push("~ under a link is how it looks, and @x,y in place of a block is a loose end: keep these as they are");
	if (layout && has((b) => b.shape)) help.push("~ is the outline of a drawn block: keep these lines as they are");
	if (pictures) help.push("![]() is the picture of a block: keep these lines as they are");
	const out = [`# ${one(board.name)}`];
	if (board.structure && board.structure !== "free") out.push(`Structure: ${board.structure}`);
	if (layout && board.detail && board.detail !== "summary") out.push(`Detail: ${board.detail}`);
	if (board.partOf) out.push(`Part of: ${board.partOf}`);
	out.push(...(board.kinds ?? []).filter((p) => theme || p.fields.length || !styles(p)).map((p) => writePattern(p, theme)), ...lines.map(writeLinkStyle));
	out.push("", `<!-- ${help.join("; ")}. -->`, "", "## Blocks");
	const kids = kidMap(board), walk = (parent, ind) => {
		for (const b of kids(parent)) {
			const title = one(b.title) || "Untitled", risky = title.match(TAIL)?.[1] !== title;
			out.push(`${ind}- [${b.id}] ${title}${b.kind || risky ? ` (${one(b.kind)})` : ""}` + (layout ? `${b.ownColor || b.color !== "plain" && !follows(rules, b) ? ` {${b.color}}` : ""} @${b.x},${b.y}${b.w || b.h ? ` =${b.w || 0}x${b.h || 0}` : ""}${b.open === false ? " [closed]" : ""}${b.full ? " [full]" : ""}` : "") + (b.graph ? " [subgraph]" : "") + (b.entrance ? " [entrance]" : ""));
			for (const f of b.fields || []) out.push(`${ind}  ${/^([-*] |=?>|= |=list\b|<!--|```|\\)/.test(f.name) ? "\\" : ""}${f.name}: ${sumOut(board, b, f)}`.trimEnd());
			if (b.list) {
				out.push(`${ind}  =list ${writeList(b.list)}`.trimEnd());
				const line = (x) => (x.board === (board.source ?? board) ? `[${x.b.id}] ` : "") + entry(board, x);
				for (const { name, entries } of grouped(listed(board, b))) {
					if (b.list.group) out.push(`${ind}  = ${groupName(b.list, name)}`);
					for (const x of entries) out.push(`${ind}  = ${b.list.group ? "  " : ""}${line(x)}`);
				}
			}
			if (layout && b.look) out.push(`${ind}  ~ look ${b.look}`);
			if (layout && b.border) out.push(`${ind}  ~ border ${writeBorder(b.border)}`);
			if (layout && b.shape) out.push(`${ind}  ~ ${writeShape(b.shape)}${b.area ? ` @${b.area.x},${b.area.y},${b.area.w}` : ""}`);
			if (pictures && b.picture) out.push(`${ind}  ${writePicture(b.picture)}`);
			for (const r of refsOut(board, b)) out.push(`${ind}  => ${r.board}${r.block ? "/" + r.block : ""} ${one(r.title)}`);
			if (b.note) for (const l of b.note.split("\n")) out.push(`${ind}  >${l && " " + l}`);
			if (hidden && b.detail) for (const l of b.detail.split("\n")) out.push(`${ind}  >>${l && " " + l}`);
			walk(b.id, ind + "  ");
		}
	};
	walk(null, "");
	if (links.length) out.push("", "## Links", ...links.flatMap((l) => {
		const look = layout && writeLook(l), [from, to] = [l.from || writeSpot(l.start), l.to || writeSpot(l.end)];
		return [`- ${from} ${l.dir} ${to}${l.label ? ": " + one(l.label) : ""}`, ...look ? ["  ~ " + look] : []];
	}));
	if (board.outside?.length) out.push("", "## Outside this part (for context only)", ...board.outside.map((l) => `- ${l.from} ${l.dir} ${l.to}${l.label ? ": " + one(l.label) : ""} (${l.other} is "${l.title}")`));
	if (board.inbox?.length) out.push("", "## Inbox", ...board.inbox.map((t) => "- " + one(t)));
	return out.join("\n") + "\n";
}
function parse(text, taken = []) {
	text = text.trim();
	const fence = text.match(/^```\w*[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/m);
	if (fence) text = fence[1].trim();
	if (text.startsWith("{")) return fromJSON(JSON.parse(text));
	const used = new Set(taken), blocks = [], pending = [], rename = /* @__PURE__ */ new Map();
	let n = 0, name = "", inLinks = false, inInbox = false, last = null, skip = false, structure, detail, isPart = false;
	const inbox = [], kinds = [], linkStyles = [], stack = [], given = /* @__PURE__ */ new Map();
	const fresh = () => {
		do
			n++;
		while (used.has("b" + n));
		return "b" + n;
	};
	const lines = text.split(/\r?\n/).map((l) => l.replace(/^\s+/, (w) => w.replace(/\t/g, "  "))), bullets = lines.some((l) => /^\s*[-*] /.test(l));
	for (const l of lines) {
		const m = l.match(/^\s*[-*] \[([\w-]+)\] /);
		if (m && !taken.includes(m[1])) used.add(m[1]);
	}
	const claimed = new Set(taken);
	const add = (title, extra = {}) => {
		const b = {
			id: fresh(),
			title,
			parent: null,
			...extra
		};
		used.add(b.id);
		claimed.add(b.id);
		blocks.push(b);
		return b;
	};
	for (const line of lines) {
		if (!line.trim() || /^\s*(<!--|```)/.test(line)) continue;
		const h = line.match(/^(#+)\s+(.*)/);
		if (h) {
			if (h[1] === "#" && !name) {
				name = h[2];
				continue;
			}
			skip = /^outside\b/i.test(h[2]);
			inLinks = /^links|^relations|^connections/i.test(h[2]);
			inInbox = /^inbox\b/i.test(h[2]);
			continue;
		}
		if (skip) continue;
		if (inInbox) {
			inbox.push(line.replace(/^\s*[-*] /, ""));
			continue;
		}
		if (!last && (bullets || name)) {
			const top = line.match(/^(structure|detail|part of):\s*(.*)$/i), v = top?.[2].trim().toLowerCase();
			if (top) {
				if (/^s/i.test(top[1])) structure = v;
				else if (/^d/i.test(top[1])) detail = v;
				else isPart = true;
				continue;
			}
			const kind = readPattern(line);
			if (kind) {
				kinds.push(kind);
				continue;
			}
			const style = readLinkStyle(line);
			if (style) {
				linkStyles.push(style);
				continue;
			}
		}
		const deep = line.match(/^\s*>> ?(.*)$/);
		if (deep) {
			if (last) last.detail = last.detail == null ? deep[1] : last.detail + "\n" + deep[1];
			continue;
		}
		const note = line.match(/^\s*> ?(.*)$/);
		if (note) {
			if (last) last.note = last.note == null ? note[1] : last.note + "\n" + note[1];
			continue;
		}
		const picture = bullets && !inLinks && readPicture(line);
		if (picture) {
			if (last) last.picture = picture;
			continue;
		}
		const ref = bullets && !inLinks && line.match(/^\s*=>\s+([\w-]+)(?:\/([\w-]+))?(?:\s+(.*))?$/);
		if (ref) {
			if (last) (last.refs ||= []).push({
				board: ref[1],
				block: ref[2],
				title: ref[3]
			});
			continue;
		}
		if (bullets && !inLinks && /^\s+= /.test(line)) continue;
		const list = bullets && !inLinks && line.match(/^\s+=list\b(.*)$/);
		if (list) {
			if (last) last.list = readList(list[1]);
			continue;
		}
		const shownAs = bullets && !inLinks && line.match(/^\s+~ look (\w+)\s*$/);
		if (shownAs) {
			if (last) last.look = shownAs[1];
			continue;
		}
		const edge = bullets && !inLinks && line.match(/^\s+~ border (.+?)\s*$/);
		if (edge) {
			if (last) last.border = readBorder(edge[1]);
			continue;
		}
		const drawn = bullets && !inLinks && line.match(/^\s+~ ([-\d,;~ ]+?)(?: @(-?\d+),(-?\d+),(\d+))?\s*$/);
		if (drawn) {
			if (last) last.shape = drawn[1];
			if (last && drawn[2]) last.area = {
				x: drawn[2],
				y: drawn[3],
				w: drawn[4]
			};
			continue;
		}
		const look = bullets && inLinks && line.match(/^\s+~ (.+)$/);
		if (look) {
			if (pending.length) pending.at(-1).look = readLook(look[1]);
			continue;
		}
		const m = line.match(/^(\s*)(?:([-*])\s+)?(.*)$/);
		if (bullets && !m[2]) {
			const f = last && !inLinks && line.match(/^\s+\\?([^:]+):(?:\s+(.*))?$/);
			if (f) (last.fields ||= []).push({
				name: f[1],
				value: f[2] || ""
			});
			continue;
		}
		const tag = !inLinks && m[3].match(/^\[([\w-]+)\]\s+(.*)$/), link = !tag && m[3].match(/^(.+?)\s+(<->|->|<-|--)\s+(.+?)(?:\s*:\s*(.*))?$/);
		if (link) {
			pending.push({
				m: link,
				look: {}
			});
			continue;
		}
		if (inLinks) continue;
		const t = (tag ? tag[2] : m[3]).trimEnd().match(TAIL), ind = m[1].length;
		while (stack.length && stack.at(-1).ind >= ind) stack.pop();
		last = add(t[1], {
			kind: t[2],
			color: t[3],
			x: t[4],
			y: t[5],
			w: t[6],
			h: t[7],
			open: !t[8],
			full: !!t[9],
			graph: !!t[10],
			entrance: !!t[11],
			parent: stack.at(-1)?.id ?? null
		});
		if (tag) {
			if (!claimed.has(tag[1])) {
				last.id = tag[1];
				claimed.add(tag[1]);
			}
			rename.set(tag[1], last.id);
		}
		given.set(last.id, {
			id: !!tag,
			color: !!t[3],
			pos: !!t[4],
			size: !!t[6]
		});
		stack.push({
			ind,
			id: last.id
		});
	}
	const links = pending.map(({ m: [, a, dir, b, label], look }) => {
		const get = (s) => {
			s = s.replace(/^\[(.*)\]$|^"(.*)"$/, "$1$2").trim();
			return rename.get(s) || (blocks.find((x) => x.title.toLowerCase() === s.toLowerCase()) || add(s)).id;
		};
		const start = readSpot(a), end = readSpot(b), A = start ? "" : get(a), B = end ? "" : get(b), on = look.on && (rename.get(look.on) ?? look.on);
		return dir === "<-" ? {
			...look,
			on,
			from: B,
			to: A,
			start: end,
			end: start,
			dir: "->",
			label
		} : {
			...look,
			on,
			from: A,
			to: B,
			start,
			end,
			dir,
			label
		};
	});
	for (const b of blocks) for (const r of b.refs ?? []) if (r.board === "this") r.block = rename.get(r.block) ?? r.block;
	const all = cleanKinds(kinds);
	for (const b of blocks) if (b.color && patternOf({ kinds: all }, b.kind)?.linked) b.ownColor = true;
	return {
		...clean({
			name,
			blocks,
			links,
			inbox,
			structure,
			detail,
			kinds,
			linkStyles
		}),
		given,
		hasStructure: !!structure,
		isPart
	};
}
// packages/format/dist/part.js
function part$1(board, id) {
	const top = id && find(board, id);
	if (!top) return board;
	const inner = new Set(board.blocks.filter((b) => within(board, b.id, id)).map((b) => b.id)), ends = (l) => {
		if (!l.from && !l.to) return inner.has(l.on ?? "") ? 2 : 0;
		return Number(!l.from || inner.has(l.from)) + Number(!l.to || inner.has(l.to));
	};
	return {
		...board,
		source: board,
		name: one(top.title) || "Untitled",
		partOf: one(board.name),
		inbox: [],
		links: board.links.filter((l) => ends(l) === 2),
		blocks: board.blocks.filter((b) => inner.has(b.id)).map((b) => b.id === id ? {
			...b,
			parent: null
		} : b),
		outside: board.links.filter((l) => ends(l) === 1 && !isLoose(l)).map((l) => {
			const o = must(board, inner.has(l.from) ? l.to : l.from);
			return {
				...l,
				other: o.id,
				title: one(o.title) || "Untitled"
			};
		}),
		kinds: board.kinds?.filter((p) => board.blocks.some((b) => inner.has(b.id) && patternOf({ kinds: [p] }, b.kind))),
		linkStyles: board.linkStyles?.filter((s) => board.links.some((l) => ends(l) === 2 && styleOf({ linkStyles: [s] }, l.label)))
	};
}
// packages/format/dist/projecttext.js
const FORMAT = "mindmapper-project";
const unfenced = (text) => {
	const t = text.trim();
	return t.match(/^```\w*[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/m)?.[1].trim() ?? t;
};
/** Null for anything that is not a project. */
function readProject(source) {
	const text = unfenced(source), boards = [], used = /* @__PURE__ */ new Set();
	const add = (id, t) => {
		const inc = parse(t), own = typeof id === "string" && /^[\w-]{1,64}$/.test(id) && !used.has(id) ? id : null;
		if (own) used.add(own);
		boards.push({
			id: own,
			inc
		});
	};
	let name = "";
	if (text.startsWith("{")) {
		let raw;
		try {
			raw = JSON.parse(text);
		} catch {
			return null;
		}
		if (raw?.format !== FORMAT || !Array.isArray(raw.boards)) return null;
		name = String(raw.name ?? "");
		for (const b of raw.boards) if (b && typeof b === "object") add(b.id, JSON.stringify(b));
	} else {
		const top = text.match(/^(?:# )?Project:[ \t]*(.*)$/m);
		if (!top) return null;
		const parts = text.slice(top.index + top[0].length).split(/^(?=# )/m).filter((t) => t.startsWith("# "));
		if (!parts.length || text.slice(0, top.index).match(/^# |^\s*[-*] /m)) return null;
		name = top[1];
		for (const t of parts) {
			const id = t.match(/^# .*\r?\n\s*Board:[ \t]*([\w-]+)[ \t]*$/m);
			add(id?.[1], id ? t.replace(/^\s*Board:.*\r?\n?/m, "") : t);
		}
	}
	if (!boards.length) return null;
	return {
		name: name.trim() || "Untitled project",
		boards
	};
}
// packages/format/dist/file.js
/** A copied or half-copied backup is still recognised, so it can be explained rather than read as an outline. */
const isBackup = (text) => /^\s*\{\s*"format"\s*:\s*"mindmapper-backup"/.test(text);
/** Without what some editors change on their own. */
const plainText = (text) => text.replace(/^\ufeff/, "").replace(/\r\n/g, "\n");
/** The board in a file, or null when there is none in it. */
function readBoard(text) {
	if (!text.trim() || isBackup(text)) return null;
	try {
		if (readProject(text)) return null;
		const got = parse(text);
		return got.blocks.length || got.inbox.length ? got : null;
	} catch {
		return null;
	}
}
const isJSON = (text) => text.trimStart().startsWith("{");
const wordsIn = (text) => text.toLowerCase().match(/\p{L}{2,}/gu) ?? [];
/**
* Any text can be read as an outline, so this finds the first line that would be gone from what is written in its place.
*/
function lostFrom(text, written) {
	if (isJSON(text)) return null;
	const kept = new Set(wordsIn(written)), own = /^\s*(#{2,} (blocks|links|relations|connections|inbox)\b|<!--.*-->\s*$|= |=> |(structure|detail): )/i;
	return text.split("\n").find((l) => !own.test(l) && wordsIn(l.replace("{plain}", "")).some((w) => !kept.has(w)))?.trim() ?? null;
}
/**
* All of a board, so that reading it back changes nothing. JSON when the file is called that, or else Markdown.
* Leaving out the layout is for boards that never had one.
*/
function fileText(board, name, { layout = true, theme = true, pictures } = {}) {
	const want = {
		layout,
		theme,
		pictures,
		hidden: true
	}, whole = part$1(board, null);
	return /\.json$/i.test(name) ? toJSON(whole, want) + "\n" : toMarkdown(whole, want);
}
// packages/format/dist/mermaid.js
const code = (s) => one(s).replace(/[#&"<>`;{}|\\]/g, (c) => `#${c.charCodeAt(0)};`);
function safeIds(board) {
	const used = /* @__PURE__ */ new Set(), map = /* @__PURE__ */ new Map();
	for (const b of board.blocks) {
		const base = "n_" + b.id.replace(/\W|-/g, "_");
		let id = base, n = 1;
		while (used.has(id)) id = base + "_" + ++n;
		used.add(id);
		map.set(b.id, id);
	}
	return map;
}
const labelOf = (b) => code((one(b.title) || "Untitled") + (b.kind ? ` (${one(b.kind)})` : ""));
function toMermaid(board) {
	if (board.structure === "states") return toStates(board);
	const ids = safeIds(board), kids = kidMap(board), out = ["flowchart TD"];
	const walk = (p, ind) => {
		for (const b of kids(p)) if (kids(b.id).length) {
			out.push(`${ind}subgraph ${ids.get(b.id)}["${labelOf(b)}"]`);
			walk(b.id, ind + "  ");
			out.push(ind + "end");
		} else out.push(`${ind}${ids.get(b.id)}["${labelOf(b)}"]`);
	};
	walk(null, "  ");
	for (const l of joining(board.links)) {
		const inside = within(board, l.from, l.to) || within(board, l.to, l.from);
		out.push(`  ${inside ? "%% " : ""}${ids.get(l.from)} ${{
			"->": "-->",
			"<->": "<-->",
			"--": "---"
		}[l.dir]}${l.label ? `|"${code(l.label)}"|` : ""} ${ids.get(l.to)}`);
	}
	return out.join("\n") + "\n";
}
function toStates(board) {
	const ids = safeIds(board), kids = kidMap(board), out = ["stateDiagram-v2"], parent = new Map(board.blocks.map((b) => [b.id, b.parent || null]));
	const arrow = (l) => {
		const t = l.label ? " : " + code(l.label).replace(/:/g, "#58;") : "", a = ids.get(l.from), b = ids.get(l.to);
		return l.dir === "<->" ? [`${a} --> ${b}${t}`, `${b} --> ${a}${t}`] : [`${a} --> ${b}${t}`];
	};
	const walk = (p, ind) => {
		for (const b of kids(p)) {
			const id = ids.get(b.id);
			out.push(`${ind}state "${labelOf(b)}" as ${id}`);
			if (kids(b.id).length) {
				out.push(`${ind}state ${id} {`);
				walk(b.id, ind + "  ");
				out.push(ind + "}");
			}
			if (/^(start|initial)( state)?$/i.test(b.kind)) out.push(`${ind}[*] --> ${id}`);
			if (/^(end|final)( state)?$/i.test(b.kind)) out.push(`${ind}${id} --> [*]`);
		}
		for (const l of joining(board.links)) if (parent.get(l.from) === p && parent.get(l.to) === p) out.push(...arrow(l).map((t) => ind + t));
	};
	walk(null, "  ");
	const cross = joining(board.links).filter((l) => parent.get(l.from) !== parent.get(l.to));
	if (cross.length) out.push("  %% Mermaid cannot draw these transitions between levels:", ...cross.flatMap(arrow).map((t) => "  %% " + t));
	return out.join("\n") + "\n";
}
// packages/format/dist/search.js
/** Without capitals and accents, and as long as `text`, so places found in one are right in the other. */
function plain(text) {
	if (/^[\0-\x7f]*$/.test(text)) return text.toLowerCase();
	let out = "";
	for (let i = 0; i < text.length; i++) out += (text[i].normalize("NFD")[0].toLowerCase() || " ")[0];
	return out;
}
const wordsOf$1 = (query) => plain(query.normalize("NFC")).split(/\s+/).filter(Boolean);
/** The part of a long text around the first word found. */
function around(text, words) {
	const t = text.normalize("NFC").replace(/\s+/g, " ").trim(), low = plain(t), at = Math.min(...words.map((w) => low.indexOf(w)).filter((i) => i >= 0)), from = at > 30 ? t.lastIndexOf(" ", at - 15) + 1 : 0, to = from + 90;
	return (from ? "…" : "") + t.slice(from, to).trim() + (to < t.length ? "…" : "");
}
function inBoard(board, words) {
	const has = (t, how = "every") => {
		const low = plain(t.normalize("NFC"));
		return words[how]((w) => low.includes(w));
	};
	const hits = [], starts = (t) => plain(t.normalize("NFC")).startsWith(words[0]);
	for (const b of board.blocks) {
		const fields = b.fields.map((f) => `${f.name}: ${f.value}`);
		if (!has([
			b.title,
			b.kind,
			...fields,
			b.note,
			b.detail
		].join("\n"))) continue;
		const hit = {
			what: "block",
			id: b.id,
			title: b.title.normalize("NFC") || "Untitled",
			path: pathOf(board, b),
			text: "",
			rank: 0
		};
		if (has(b.title)) hit.rank = starts(b.title) ? 0 : 1;
		else {
			const seen = [
				b.kind,
				...fields,
				b.note
			].filter(Boolean), at = seen.find((t) => has(t)) ?? seen.find((t) => has(t, "some"));
			hit.text = at ? around(at, words) : has(b.detail, "some") ? "In the hidden note" : "";
			hit.rank = !at ? 4 : at === b.note ? 3 : 2;
		}
		hits.push(hit);
	}
	const end = (id) => id ? nameOf$1(board, id) : "the map";
	for (const l of board.links) if (l.label && has(l.label)) hits.push({
		what: "link",
		id: l.id,
		title: l.label.normalize("NFC"),
		path: "",
		text: `Link: ${end(l.from)} ${l.dir === "->" ? "→" : l.dir === "<->" ? "↔" : "—"} ${end(l.to)}`,
		rank: 2
	});
	board.inbox.forEach((t, i) => {
		if (has(t)) hits.push({
			what: "idea",
			id: String(i),
			title: around(t, words),
			path: "",
			text: "In the inbox",
			rank: 2
		});
	});
	return hits.sort((a, b) => a.rank - b.rank);
}
/** Boards with something in them that matches: the best matches first, and the open board before equals. */
function search(boards, query, open) {
	const words = wordsOf$1(query);
	if (!words.length) return [];
	const best = (f) => f.named ? 0 : f.hits[0].rank;
	return boards.map((board) => {
		const name = plain(board.name.normalize("NFC"));
		return {
			board,
			named: words.every((w) => name.includes(w)),
			hits: inBoard(board, words)
		};
	}).filter((f) => f.named || f.hits.length).sort((a, b) => best(a) - best(b) || +(b.board.id === open) - +(a.board.id === open));
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** What an @ may be followed by to mean this ref: it remembers "Board / Block", and either name may hold a slash. */
const names = (r) => {
	const parts = r.title.split(" / ");
	return r.block ? parts.slice(1).map((_, i) => parts.slice(i + 1).join(" / ")) : [r.title];
};
/** A text in pieces: plain ones, and names that lead somewhere. A name may run over a line end. */
function tagged(text, refs = []) {
	if (!refs.length || !text.includes("@")) return text ? [text] : [];
	const by = /* @__PURE__ */ new Map();
	for (const r of refs) for (const n of names(r)) if (n && !by.has(n)) by.set(n, r);
	const any = [...by.keys()].sort((a, b) => b.length - a.length).map((n) => esc(n).replace(/ /g, "\\s+")).join("|");
	if (!any) return [text];
	const out = [];
	let at = 0;
	for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])@(${any})(?![\\p{L}\\p{N}])`, "gu"))) {
		if (m.index > at) out.push(text.slice(at, m.index));
		out.push({
			text: m[0],
			ref: by.get(m[1].replace(/\s+/g, " "))
		});
		at = m.index + m[0].length;
	}
	if (at < text.length) out.push(text.slice(at));
	return out;
}
/** The refs a text names, each once. */
const refsIn = (text, refs) => [...new Set(tagged(text, refs).flatMap((p) => typeof p === "string" ? [] : [p.ref]))];
const both = (b) => b.note + "\n" + b.detail;
/** The refs that no note names. Only these need a mark of their own. */
function untold(b) {
	if (!b.refs) return [];
	const told = refsIn(both(b), b.refs);
	return b.refs.filter((r) => !told.includes(r));
}
// packages/cli/src/files.ts
/** What went wrong, in words for whoever typed the command. */
var Stop = class extends Error {};
function openBoard(world, name) {
	const text = plainText(world.read(name)), parsed = readBoard(text);
	if (!parsed) {
		if (isBackup(text)) throw new Stop(`${name} is a backup of several boards. Export one board, or keep it in a file.`);
		if (readProject(text)) throw new Stop(`${name} holds a whole project. Export one of its boards instead.`);
		throw new Stop(`There is no board in ${name}.`);
	}
	const { given, hasStructure: _, isPart: __, ...content } = parsed;
	return {
		name,
		text,
		parsed,
		board: {
			...content,
			id: HERE,
			updated: 0
		},
		placed: [...given.values()].some((g) => g.pos || g.size || g.color) || content.blocks.some((b) => b.look || b.border || b.shape) || content.links.some((l) => isLoose(l) || Object.keys(lookOf(l)).length)
	};
}
const written = ({ board, text, placed }) => fileText(board, isJSON(text) ? "a.json" : "a.md", {
	layout: placed,
	pictures: knowsPictures(text) || board.blocks.some((b) => b.picture)
});
/** The same, for a command that writes it back. */
function openToChange(world, name) {
	const file = openBoard(world, name);
	if (file.parsed.isPart) throw new Stop(`${name} holds only a part of a board, so it can be merged but not changed.`);
	const lost = lostFrom(file.text, written(file));
	if (lost) throw new Stop(`${name} was not changed, because it holds more than a board. This would be lost: ${lost}`);
	return file;
}
/** In the format it is in already, whatever it is called. False when nothing changed. */
function saveBoard(world, file) {
	const { name, text } = file;
	const now = written(file);
	if (now === text && name !== "-") return false;
	world.write(name, now);
	return now !== text;
}
/** A block by its id, or by its title when no other has the same. */
function blockOf(board, said) {
	const by = find(board, said) ?? find(board, said.replace(/^\[(.*)\]$/, "$1"));
	if (by) return by;
	const all = board.blocks.filter((b) => low(b.title) === low(said));
	if (all.length === 1) return all[0];
	throw new Stop(all.length ? `Several blocks are called "${said}". Use an id: ${all.map((b) => b.id).join(", ")}.` : `There is no block "${said}". "mindmapper show" lists them with their ids.`);
}
// packages/layout/dist/arrange.js
const PLAIN = (d) => d !== "->", range = (n) => Array.from({ length: n }, (_, i) => i);
const LOOKS = {
	tree: {
		sep: 28,
		gap: 60,
		most: 1e400
	},
	flow: {
		sep: 44,
		gap: 68,
		most: 5
	},
	states: {
		sep: 52,
		gap: 88,
		most: 3
	}
};
function place(structure, n, links, dim, meta) {
	const look = LOOKS[structure], out = Array(n), comps = split(n, links), linked = comps.filter((c) => c.length > 1), loose = comps.filter((c) => c.length === 1).map((c) => c[0]);
	const parts = linked.map((ids) => {
		const at = new Map(ids.map((id, i) => [id, i])), es = links.filter((l) => at.has(l.a)).map((l) => ({
			...l,
			a: at.get(l.a),
			b: at.get(l.b)
		})), d = (i) => dim(ids[i]);
		const pos = structure === "tree" ? tree(ids.length, es, d, look) : layers(ids.length, es, d, (i) => meta(ids[i]), look);
		const x0 = Math.min(...pos.map((p) => p.x)), y0 = Math.min(...pos.map((p) => p.y));
		return {
			ids,
			pos: pos.map((p) => ({
				x: p.x - x0,
				y: p.y - y0
			})),
			w: Math.max(...pos.map((p, i) => p.x + d(i).w)) - x0,
			h: Math.max(...pos.map((p, i) => p.y + d(i).h)) - y0
		};
	});
	const wide = Math.max(560, ...parts.map((p) => p.w));
	let x = 0, y = 0, high = 0;
	for (const p of parts) {
		if (x && x + p.w > wide) {
			x = 0;
			y += high + 56;
			high = 0;
		}
		p.ids.forEach((id, i) => out[id] = {
			x: x + p.pos[i].x,
			y: y + p.pos[i].y
		});
		x += p.w + 56;
		high = Math.max(high, p.h);
	}
	if (parts.length) y += high + 56;
	const cols = parts.length ? Math.max(1, Math.min(4, Math.round(wide / 190))) : Math.ceil(Math.sqrt(loose.length));
	for (let i = 0; i < loose.length; i += cols) {
		let cx = 0, tall = 0;
		for (const id of loose.slice(i, i + cols)) {
			out[id] = {
				x: cx,
				y
			};
			cx += dim(id).w + 14;
			tall = Math.max(tall, dim(id).h);
		}
		y += tall + 14;
	}
	return out;
}
function split(n, links) {
	const near = range(n).map(() => []), seen = Array(n), out = [];
	for (const l of links) {
		near[l.a].push(l.b);
		near[l.b].push(l.a);
	}
	for (let s = 0; s < n; s++) if (!seen[s]) {
		const q = [s];
		seen[s] = true;
		for (const a of q) for (const b of near[a]) if (!seen[b]) {
			seen[b] = true;
			q.push(b);
		}
		out.push(q.sort((a, b) => a - b));
	}
	return out;
}
function acyclic(n, pairs, first) {
	const next = range(n).map(() => []), state = Array(n).fill(0), got = /* @__PURE__ */ new Set(), out = [];
	for (const [a, b] of pairs) if (a !== b) next[a].push(b);
	const add = (a, b) => {
		const k = a + "," + b;
		if (!got.has(k)) {
			got.add(k);
			out.push([a, b]);
		}
	};
	const walk = (a) => {
		state[a] = 1;
		for (const b of next[a]) if (state[b] === 1) add(b, a);
		else {
			add(a, b);
			if (!state[b]) walk(b);
		}
		state[a] = 2;
	};
	for (const a of first) if (!state[a]) walk(a);
	return out;
}
function ranks(n, pairs) {
	const ins = Array(n).fill(0), next = range(n).map(() => []), rank = Array(n).fill(0), has = Array(n).fill(false);
	for (const [a, b] of pairs) {
		next[a].push(b);
		ins[b]++;
		has[b] = true;
	}
	const q = range(n).filter((i) => !ins[i]);
	for (const a of q) for (const b of next[a]) {
		rank[b] = Math.max(rank[b], rank[a] + 1);
		if (!--ins[b]) q.push(b);
	}
	for (let i = 0; i < n; i++) if (!has[i] && next[i].length) rank[i] = Math.min(...next[i].map((b) => rank[b])) - 1;
	return rank;
}
const unitOf = (at, size, rank = 0) => ({
	at,
	...size,
	kids: [],
	up: null,
	rank,
	gone: false,
	subs: [],
	edge: /* @__PURE__ */ new Map(),
	x: 0,
	dx: 0
});
function tree(n, links, dim, { sep, gap }) {
	const team = range(n), of = (i) => team[i] === i ? i : of(team[i]), size = Array(n).fill(1), pairs = links.filter((l) => !PLAIN(l.dir)).map((l) => [l.a, l.b]), couples = [];
	for (const l of links) if (PLAIN(l.dir)) {
		const a = of(l.a), b = of(l.b);
		if (a === b) {
			couples.push(l);
			continue;
		}
		const kin = pairs.some(([p, c]) => of(p) === a && of(c) === b || of(p) === b && of(c) === a);
		if (!pairs.length || kin || size[a] + size[b] > 3) {
			if (!kin) pairs.push([l.a, l.b]);
			continue;
		}
		team[Math.max(a, b)] = Math.min(a, b);
		size[Math.min(a, b)] += size[Math.max(a, b)];
		couples.push(l);
	}
	const units = /* @__PURE__ */ new Map();
	for (let i = 0; i < n; i++) {
		const t = of(i);
		const u = units.get(t);
		if (u) u.push(i);
		else units.set(t, [i]);
	}
	const list = [...units.values()].map((ids) => {
		if (ids.length === 3) {
			const deg = (i) => couples.filter((l) => l.a === i || l.b === i).length, mid = ids.find((i) => deg(i) > 1) ?? ids[1];
			ids = [
				ids.find((i) => i !== mid),
				mid,
				ids.findLast((i) => i !== mid)
			];
		}
		let x = 0;
		const at = [];
		ids.forEach((id, k) => {
			if (k) {
				const l = couples.filter((l) => [l.a, l.b].includes(id) && [l.a, l.b].includes(ids[k - 1]));
				x += Math.max(sep, ...l.map((l) => l.lw + 20));
			}
			at.push({
				id,
				x,
				y: 0
			});
			x += dim(id).w;
		});
		return unitOf(at, {
			w: x,
			h: Math.max(...ids.map((i) => dim(i).h))
		});
	});
	const unit = Array(n);
	list.forEach((u, k) => u.at.forEach((m) => unit[m.id] = k));
	const ties = pairs.map(([a, b]) => [unit[a], unit[b]]), edges = acyclic(list.length, ties, startFirst(list.length, ties));
	const rank = ranks(list.length, edges);
	list.forEach((u, k) => u.rank = rank[k]);
	for (const [a, b] of edges) {
		const u = list[b];
		if (u.up == null || rank[a] > rank[u.up]) u.up = a;
	}
	list.forEach((u, k) => {
		if (u.up != null) list[u.up].kids.push(k);
	});
	for (const u of [...list]) {
		const small = u.kids.filter((k) => !list[k].kids.length && list[k].at.length === 1 && list[k].rank === u.rank + 1);
		if (small.length < 6) continue;
		const cols = Math.max(3, Math.ceil(Math.sqrt(small.length))), at = [];
		let y = 0, w = 0;
		for (let i = 0; i < small.length; i += cols) {
			let x = 0, high = 0;
			for (const k of small.slice(i, i + cols)) {
				const id = list[k].at[0].id;
				at.push({
					id,
					x,
					y
				});
				x += dim(id).w + 14;
				high = Math.max(high, dim(id).h);
			}
			w = Math.max(w, x - 14);
			y += high + 14;
		}
		list.push(unitOf(at, {
			w,
			h: y - 14
		}, u.rank + 1));
		const spot = u.kids.indexOf(small[0]);
		u.kids = u.kids.filter((k) => !small.includes(k));
		u.kids.splice(Math.min(spot, u.kids.length), 0, list.length - 1);
		for (const k of small) list[k].gone = true;
	}
	const under = new Set(list.flatMap((u) => u.kids));
	const merge = (left, right, shift) => {
		for (const [r, [a, b]] of right) {
			const o = left.get(r);
			left.set(r, o ? [Math.min(o[0], a + shift), Math.max(o[1], b + shift)] : [a + shift, b + shift]);
		}
	};
	const clear = (left, right) => {
		let s = -1e400;
		for (const [r, [a]] of right) {
			const l = left.get(r);
			if (l) s = Math.max(s, l[1] - a + sep);
		}
		return s;
	};
	const row = (subs) => {
		const all = /* @__PURE__ */ new Map();
		subs.forEach((s, i) => {
			const d = i ? clear(all, s.edge) : 0;
			s.dx = d === -1e400 ? subs[i - 1].dx : d;
			merge(all, s.edge, s.dx);
		});
		return all;
	};
	const hang = (u) => {
		u.subs = u.kids.map((k) => hang(list[k]));
		const edge = row(u.subs);
		let x = 0;
		if (u.subs.length) {
			const mid = (s) => {
				const m = s.at.filter((m) => pairs.some(([p, c]) => c === m.id && u.at.some((o) => o.id === p))), use = m.length ? m : s.at;
				return s.dx + s.x + (Math.min(...use.map((m) => m.x)) + Math.max(...use.map((m) => m.x + dim(m.id).w))) / 2;
			};
			x = (mid(u.subs[0]) + mid(u.subs.at(-1))) / 2 - u.w / 2;
		}
		u.x = x;
		const same = edge.get(u.rank);
		edge.set(u.rank, same ? [Math.min(x, same[0]), Math.max(x + u.w, same[1])] : [x, x + u.w]);
		u.edge = edge;
		return u;
	};
	const roots = list.filter((u, k) => !u.gone && !under.has(k)).map(hang);
	row(roots);
	const low = Math.min(...list.map((u) => u.rank)), tall = [];
	for (const u of list) if (!u.gone) tall[u.rank - low] = Math.max(tall[u.rank - low] || 0, u.h);
	const top = [];
	let y = 0;
	for (let r = 0; r < tall.length; r++) {
		top[r] = y;
		if (tall[r]) y += tall[r] + gap;
	}
	const out = Array(n), put = (u, dx) => {
		for (const m of u.at) out[m.id] = {
			x: dx + u.x + m.x,
			y: top[u.rank - low] + m.y
		};
		for (const s of u.subs) put(s, dx + s.dx);
	};
	for (const r of roots) put(r, r.dx);
	return out;
}
const startFirst = (n, pairs, first = () => false) => {
	const ins = Array(n).fill(0);
	for (const [a, b] of pairs) if (a !== b) ins[b]++;
	return range(n).sort((a, b) => +first(b) - +first(a) || +!ins[b] - +!ins[a] || a - b);
};
function layers(n, links, dim, meta, { sep, gap, most }) {
	const raw = links.map((l) => [l.a, l.b]), pairs = acyclic(n, raw, startFirst(n, raw, (i) => /^(start|initial|begin)\b/.test(meta(i))));
	let rank = ranks(n, pairs);
	{
		const low = Math.min(...rank);
		rank = rank.map((r) => r - low);
	}
	{
		const order = range(n).sort((a, b) => rank[a] - rank[b] || a - b), rows = [];
		for (const i of order) (rows[rank[i]] ||= []).push(i);
		let r = 0;
		for (const row of rows) {
			if (!row) continue;
			const cuts = Math.ceil(row.length / most), per = Math.ceil(row.length / cuts);
			row.forEach((i, k) => rank[i] = r + Math.floor(k / per));
			r += cuts;
		}
	}
	const node = range(n).map((i) => ({
		w: dim(i).w,
		h: dim(i).h,
		r: rank[i],
		up: [],
		down: []
	})), join = (a, b, k) => {
		node[a].down.push([b, k]);
		node[b].up.push([a, k]);
	};
	const lanes = pairs.reduce((s, [a, b]) => s + rank[b] - rank[a] - 1, 0) < 3e3;
	for (const [a, b] of pairs) {
		if (rank[b] - rank[a] < 2 || !lanes) {
			if (rank[b] - rank[a] === 1) join(a, b, 1);
			continue;
		}
		let from = a;
		for (let r = rank[a] + 1; r < rank[b]; r++) {
			node.push({
				w: 20,
				h: 0,
				r,
				up: [],
				down: [],
				lane: true
			});
			join(from, node.length - 1, 6);
			from = node.length - 1;
		}
		join(from, b, 6);
	}
	let rows = [];
	node.forEach((v, i) => (rows[v.r] ||= []).push(i));
	const crossings = (rs) => {
		const p = [];
		let c = 0;
		for (const r of rs) r.forEach((i, k) => p[i] = k);
		for (const r of rs) {
			const seen = [];
			for (const i of r) {
				const ds = node[i].down.map(([b]) => p[b]).sort((a, b) => a - b);
				for (const d of ds) for (const s of seen) if (s > d) c++;
				seen.push(...ds);
			}
		}
		return c;
	};
	let best = rows.map((r) => [...r]), few = crossings(best);
	for (let pass = 0; pass < 16 && few; pass++) {
		const down = pass % 2 === 0, p = [];
		for (const r of rows) r.forEach((i, k) => p[i] = k);
		for (const r of down ? rows : [...rows].reverse()) {
			const key = new Map(r.map((i) => {
				const near = node[i][down ? "up" : "down"];
				return [i, near.length ? near.reduce((s, [j]) => s + p[j], 0) / near.length : p[i]];
			}));
			r.sort((a, b) => key.get(a) - key.get(b) || p[a] - p[b]);
			r.forEach((i, k) => p[i] = k);
		}
		const c = crossings(rows);
		if (c < few) {
			few = c;
			best = rows.map((r) => [...r]);
		}
	}
	rows = best;
	const x = Array(node.length), space = (a, b) => (node[a].w + node[b].w) / 2 + (node[a].lane && node[b].lane ? 18 : node[a].lane || node[b].lane ? 26 : sep);
	for (const r of rows) {
		let at = 0;
		r.forEach((i, k) => {
			if (k) at += space(r[k - 1], i);
			x[i] = at;
		});
		const c = at / 2;
		for (const i of r) x[i] -= c;
	}
	const settle = (r, sides) => {
		let off = 0;
		const heap = [];
		r.forEach((i, k) => {
			if (k) off += space(r[k - 1], i);
			const near = sides.flatMap((s) => node[i][s]), w = near.reduce((s, [, k]) => s + k, 0), want = w ? near.reduce((s, [j, k]) => s + x[j] * k, 0) / w : x[i];
			heap.push({
				v: want - off,
				w: w || .1,
				items: [[i, off]]
			});
			while (heap.length > 1 && heap.at(-2).v > heap.at(-1).v) {
				const b = heap.pop(), a = heap.at(-1);
				a.v = (a.v * a.w + b.v * b.w) / (a.w + b.w);
				a.w += b.w;
				a.items.push(...b.items);
			}
		});
		for (const g of heap) for (const [i, o] of g.items) x[i] = g.v + o;
	};
	for (let pass = 0; pass < 10; pass++) {
		for (const r of rows) settle(r, ["up"]);
		for (const r of [...rows].reverse()) settle(r, ["down"]);
	}
	for (let pass = 0; pass < 6; pass++) for (const r of rows) settle(r, ["up", "down"]);
	const out = Array(n);
	let y = 0;
	for (const r of rows) {
		const high = Math.max(...r.map((i) => node[i].h));
		for (const i of r) if (i < n) out[i] = {
			x: x[i] - node[i].w / 2,
			y: y + (high - node[i].h) / 2
		};
		y += high + gap;
	}
	return out;
}
// packages/layout/dist/taken.js
const CELL = 256;
var Taken = class {
	/** Boxes by the squares of a grid they touch, so that only those nearby are looked at. */
	cells = /* @__PURE__ */ new Map();
	near({ x, y, w, h }) {
		const keys = [];
		for (let i = Math.floor(x / CELL); i <= Math.floor((x + w) / CELL); i++) for (let j = Math.floor(y / CELL); j <= Math.floor((y + h) / CELL); j++) keys.push(i * 1e6 + j);
		return keys;
	}
	add(b) {
		for (const k of this.near(b)) {
			const cell = this.cells.get(k);
			if (cell) cell.push(b);
			else this.cells.set(k, [b]);
		}
	}
	free(b) {
		return !this.near(b).some((k) => this.cells.get(k)?.some((o) => b.x + b.w > o.x && b.x < o.x + o.w && b.y + b.h > o.y && b.y < o.y + o.h));
	}
};
// packages/layout/dist/text.js
const fonts = (family) => ({
	t: `700 18px ${family}`,
	l: `700 23px ${family}`,
	k: `500 13px ${family}`,
	n: `400 14px ${family}`,
	f: `500 14px ${family}`
});
const FONT = fonts("Figtree, system-ui, sans-serif");
const canvas = () => {
	const ctx = document.createElement("canvas").getContext("2d");
	return (text, font) => {
		ctx.font = font;
		return ctx.measureText(text).width;
	};
}, estimate = (text, font) => text.length * .55 * parseFloat(font.split(" ")[1]);
let measureText = null;
const widthOf = (text, font) => (measureText ??= typeof document === "undefined" ? estimate : canvas())(text, font);
const wrapped = /* @__PURE__ */ new Map(), shortened = /* @__PURE__ */ new Map();
function wrap(text, font, max) {
	const key = font + max + "|" + text;
	let r = wrapped.get(key);
	if (!r) {
		if (wrapped.size > 5e3) wrapped.clear();
		wrapped.set(key, r = measure(text, font, max));
	}
	return r;
}
function cut(text, font, max) {
	const key = font + max + "|" + text;
	let r = shortened.get(key);
	if (r != null) return r;
	if (shortened.size > 5e3) shortened.clear();
	r = text;
	if (widthOf(text, font) > max) {
		let lo = 0, hi = Math.min(text.length, 400);
		while (lo < hi) {
			const n = lo + hi + 1 >> 1;
			if (widthOf(text.slice(0, n).trimEnd() + "…", font) <= max) lo = n;
			else hi = n - 1;
		}
		r = text.slice(0, lo).trimEnd() + "…";
	}
	shortened.set(key, r);
	return r;
}
const lengths = /* @__PURE__ */ new Map();
function widest(lines, font) {
	const key = font + lines.join("\n");
	let r = lengths.get(key);
	if (r == null) {
		if (lengths.size > 2e3) lengths.clear();
		lengths.set(key, r = Math.max(0, ...lines.map((l) => widthOf(l, font))));
	}
	return r;
}
const LINES$1 = 200;
function measure(text, font, max) {
	const fits = (s) => s.length <= 1e3 && widthOf(s, font) <= max, out = [];
	for (const para of String(text).split("\n")) {
		let line = "";
		for (let word of para.split(" ")) {
			if (out.length >= LINES$1) {
				out[199] = "…";
				return out.slice(0, LINES$1);
			}
			const next = line ? line + " " + word : word;
			if (fits(next)) {
				line = next;
				continue;
			}
			if (line) out.push(line);
			while (out.length <= LINES$1 && !fits(word) && word.length > 1) {
				let n = 1, over = 2;
				while (over < word.length && fits(word.slice(0, over))) {
					n = over;
					over *= 2;
				}
				for (over = Math.min(over, word.length); over - n > 1;) {
					const mid = n + over >> 1;
					if (fits(word.slice(0, mid))) n = mid;
					else over = mid;
				}
				out.push(word.slice(0, n));
				word = word.slice(n);
			}
			line = word;
		}
		out.push(line);
	}
	return out;
}
/** How much of a live list shows before its card is opened. */
const FEW = 6, MOST = 200, BETWEEN = 12;
/** Whether contents are placed anywhere in a drawn shape, rather than from the top of a card. */
const isRegion = (b) => !!b?.shape && !b.graph;
/** The size a shape has when nothing in it asks for more. */
const ownSize = (b) => ({
	w: b.w || 220,
	h: b.h || 160
});
/** The room that the text of a shape needs, of the frame it is written in. */
const wordsOf = (face) => ({
	w: face.w - 12,
	h: face.h - 10
});
/** Head and shoulders, where a portrait has no picture yet. */
function faceless(x, y, w, h) {
	const r = Math.min(w, h) * .2, cx = x + w / 2, cy = y + h * .42, b = y + h, s = r * 1.9;
	return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0ZM${cx - s} ${b}C${cx - s} ${cy + r * 1.1} ${cx + s} ${cy + r * 1.1} ${cx + s} ${b}Z`;
}
/** Where each line of a live list stands: one column, or its groups side by side as far as there is room. */
function entries(list, groups, most, w) {
	const lines = [], cols = list.group ? Math.max(1, Math.min(groups.length, Math.floor((w + BETWEEN) / 136))) : 1, wide = (w - (cols - 1) * BETWEEN) / cols;
	let top = 0, low = 0;
	groups.forEach(({ name, entries }, i) => {
		if (i && i % cols === 0) top = low + 6;
		const x = Math.round(i % cols * (wide + BETWEEN));
		let y = top;
		const say = (text, more = {}) => {
			lines.push({
				text: cut(text, more.head ? FONT.f : FONT.n, wide),
				x,
				y,
				...more
			});
			y += 26;
		};
		if (list.group) say(`${groupName(list, name)} ${entries.length}`, { head: true });
		for (const { ref, value } of entries.slice(0, most)) say(ref.title + (value ? ` · ${value}` : ""), { ref });
		if (entries.length > most) say(`and ${entries.length - most} more`);
		low = Math.max(low, y);
	});
	if (!groups.length) lines.push({
		text: "Nothing found",
		x: 0,
		y: 0
	});
	return {
		lines,
		h: low || 26
	};
}
/** The mark of a card with refs: an arrow leaving it, 9 px square. */
const REF_MARK = "M1 8 8 1M3 1h5v5";
function layout(board, root = null, was) {
	const kids = byParent(board.blocks), map = /* @__PURE__ */ new Map(), lookOfKind = kindLooks(board), tagged = kindTags(board);
	/** Whether a card shows what other blocks say. */
	const looksAround = (b) => !!b.list || !!b.fields?.some((f) => isSum(f.value));
	const size = (b) => {
		const ks = kids.get(b.id) || [], inner = ks.map(size), old = was?.get(b.id);
		if (old?.b === b && old.inner.length === inner.length && inner.every((k, i) => k === old.inner[i]) && !looksAround(b)) return old;
		const open = !!b.graph || !ks.length || b.open !== false, box = open && !b.graph && ks.length > 0;
		const own = ownSize(b);
		const wants = b.shape ? "card" : b.look ?? lookOfKind(b.kind), look = wants === "label" && ks.length ? "card" : wants, framed = look === "portrait", lh = look === "label" ? 28 : 22;
		const groups = b.list ? grouped(listed(board, b)) : [], found = groups.reduce((n, g) => n + g.entries.length, 0);
		let w = b.shape ? Math.min(300, Math.max(168, own.w * .7)) : Math.max(96, b.w || (framed ? 136 : look === "label" ? Math.min(280, Math.ceil(widest([b.title || "Untitled"], FONT.l)) + 28) : b.list?.group ? Math.max(168, Math.min(3, groups.length) * 136 - BETWEEN + 28) : 168)), low = 0;
		const left = Math.min(0, ...inner.map((k) => k.sx < 0 ? k.b.x + k.sx : 0)), top = Math.min(0, ...inner.map((k) => k.sy < 0 ? k.b.y + k.sy : 0));
		if (box && !b.shape) for (const k of inner) {
			w = Math.max(w, k.b.x + k.sx - left + k.w + 28);
			low = Math.max(low, k.b.y + k.sy - top + k.h);
		}
		const max = w - 28, usual = board.detail || "summary", level = b.full ? "full" : usual, whole = b.fields ? shownFields(board, b) : [], life = framed ? lifeOf(whole) : "", fields = framed && level !== "full" ? whole.filter((f) => !isLife(f)) : whole, set = fields.filter((f) => f.value), empty = fields.filter((f) => !f.value).map((f) => f.name);
		const said = tagged(b.kind) ? b.kind : "";
		const long = set.length ? set.length > 1 ? set.map((f) => f.value).join(" · ") : `${set[0].name}: ${set[0].value}` : (b.note || "").split("\n").find((l) => l.trim()) || "", line = usual === "summary" && long ? cut(long, set.length ? FONT.f : FONT.n, max) : "";
		const more = usual === "names" ? !!(said || b.note || fields.length || b.list) : usual === "summary" && (line !== long || set.length > 1 || b.full && empty.length > 0 || (set.length ? !!b.note : (b.note || "").trim() !== long.trim()) || groups.some((g) => g.entries.length > FEW));
		const corner = b.graph ? "enter" : ks.length ? open ? "open" : "shut" : more ? b.full ? "open" : "shut" : "";
		const pictured = framed || !b.shape && !!b.picture && look === "card", title = wrap(b.title || "Untitled", look === "label" ? FONT.l : FONT.t, max - (corner && !pictured ? 24 : 0));
		const count = b.graph ? ks.length ? ks.length + " inside" : "empty subgraph" : open ? "" : ks.length + " inside";
		const info = (level === "names" ? [count, b.list ? `${found} listed` : ""] : [
			said,
			framed && level !== "full" ? life : "",
			count,
			b.detail ? "hidden note" : "",
			b.entrance ? "entrance" : ""
		]).filter(Boolean).join(", ");
		const kind = info ? wrap(info, FONT.k, max) : [];
		const rows = level === "full" ? [...set.map((f) => `${f.name}: ${f.value}`), ...empty.length ? [empty.join(", ") + ":"] : []].flatMap((t) => wrap(t, FONT.f, max)) : level === "summary" && set.length ? [line] : [];
		const note = level === "full" ? b.note ? wrap(b.note, FONT.n, max) : [] : level === "summary" && !set.length && line ? [line] : [];
		const list = level === "names" || !b.list ? null : entries(b.list, groups, level === "full" ? MOST : FEW, max);
		const frameAt = framed ? 10 : 0, picW = w - 2 * frameAt, natural = Math.round(picW * (framed ? 1.12 : .56));
		/** Everything under a picture `picH` high. */
		const stack = (picH) => {
			const titleY = pictured ? frameAt + picH + (framed ? 7 : 9) : 12, kindY = titleY + title.length * lh, rowsY = kindY + kind.length * 18 + 5, noteY = rowsY + (rows.length ? rows.length * 19 + (note.length ? 5 : 0) : 0);
			const says = note.length ? noteY + note.length * 19 : rows.length ? rowsY + rows.length * 19 : kindY + kind.length * 18, listY = says + 4, end = list ? listY + list.h : says;
			return {
				picH,
				titleY,
				kindY,
				rowsY,
				noteY,
				listY,
				head: end + (away ? 20 : marks.length ? 16 : 12),
				marksY: end + 4
			};
		};
		const names = level === "names", away = untold(b).length > 0, marks = [
			names && more && "more",
			away && "refs",
			names && b.detail && "hidden"
		].filter((m) => !!m);
		let at = stack(natural);
		if (pictured && b.h && !ks.length) at = stack(Math.round(Math.max(natural * .5, natural + b.h - Math.max(48, at.head))));
		const { picH, titleY, kindY, rowsY, noteY, listY, head, marksY } = at;
		let mini = null;
		if (b.graph && inner.length) {
			const spots = inner.map((k) => ({
				x: k.b.x + k.sx,
				y: k.b.y + k.sy,
				w: k.w,
				h: k.h
			})), x0 = Math.min(...spots.map((k) => k.x)), y0 = Math.min(...spots.map((k) => k.y));
			const bw = Math.max(...spots.map((k) => k.x + k.w)) - x0, bh = Math.max(...spots.map((k) => k.y + k.h)) - y0, s = Math.min((w - 28) / bw, 80 / bh, .4);
			mini = {
				y: head,
				h: bh * s,
				rects: inner.map((k, i) => ({
					x: (spots[i].x - x0) * s,
					y: (spots[i].y - y0) * s,
					w: k.w * s,
					h: k.h * s,
					color: k.b.color || "plain",
					...k.b.shape ? { shape: k.b.shape } : {}
				}))
			};
		}
		let frame;
		if (b.shape) {
			const text = Math.max(widest(title, FONT.t) + (corner ? 24 : 0), widest(kind, FONT.k), widest(rows, FONT.f), widest(note, FONT.n), ...list?.lines.map((l) => l.x + widthOf(l.text, l.head ? FONT.f : FONT.n)) ?? [], ...mini?.rects.map((m) => m.x + m.w) ?? []);
			const face = {
				w: Math.ceil(text) + 28,
				h: head + (mini ? mini.h + 14 : 0)
			}, kids = box ? inner.map((k) => ({
				x: k.b.x + k.sx,
				y: k.b.y + k.sy,
				w: k.w,
				h: k.h
			})) : [], fit = fitShape(b.shape, own.w, own.h, wordsOf(face), kids), big = {
				w: Math.round(own.w * fit.k),
				h: Math.round(own.h * fit.k)
			};
			frame = {
				...big,
				sx: fit.dx,
				sy: fit.dy,
				ox: -fit.dx,
				oy: -fit.dy,
				poly: outline(stretch(b.shape, big.w / UNIT, big.h / UNIT)),
				face: {
					...face,
					x: Math.round(fit.text.x - fit.dx - face.w / 2),
					y: Math.round(fit.text.y - fit.dy - face.h / 2)
				}
			};
		} else frame = {
			w,
			h: Math.max(48, head + (box ? low + 14 : 0) + (mini ? mini.h + 14 : 0), open && b.h || 0),
			sx: 0,
			sy: 0,
			ox: 14 - left,
			oy: head - top
		};
		return {
			b,
			x: 0,
			y: 0,
			depth: 0,
			visible: false,
			mini,
			...frame,
			head,
			box,
			corner,
			open,
			look,
			...pictured ? { pic: {
				x: frameAt,
				y: frameAt,
				w: picW,
				h: picH
			} } : {},
			...list ? { listed: {
				y: listY,
				lines: list.lines
			} } : {},
			title,
			titleY,
			lh,
			kind,
			rows,
			note,
			marks,
			kindY,
			rowsY,
			noteY,
			marksY,
			inner
		};
	};
	/** Sizes stay as they were found; a rectangle of an earlier layout is copied before it says anything new. */
	const place = (r, x, y, depth, visible) => {
		map.set(r.b.id, r);
		const inner = r.inner.map((k) => place(k, x + r.ox + k.b.x + k.sx, y + r.oy + k.b.y + k.sy, depth + 1, visible && r.open && !r.b.graph)), it = r.x === x && r.y === y && r.depth === depth && r.visible === visible && inner.every((k, i) => k === r.inner[i]) ? r : {
			...r,
			x,
			y,
			depth,
			visible,
			inner
		};
		if (it !== r) map.set(r.b.id, it);
		return it;
	};
	for (const b of kids.get(root) || []) {
		const r = size(b);
		place(r, b.x + r.sx, b.y + r.sy, 0, true);
	}
	return map;
}
function union(all) {
	const x = Math.min(...all.map((b) => b.x)), y = Math.min(...all.map((b) => b.y));
	return {
		x,
		y,
		w: Math.max(...all.map((b) => b.x + b.w)) - x,
		h: Math.max(...all.map((b) => b.y + b.h)) - y
	};
}
function bounds(map) {
	const rs = [...map.values()].filter((r) => r.visible);
	if (!rs.length) return null;
	const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
	return {
		x,
		y,
		w: Math.max(...rs.map((r) => r.x + r.w)) - x,
		h: Math.max(...rs.map((r) => r.y + r.h)) - y
	};
}
// packages/layout/dist/edges.js
/** Where lines to a block aim: its middle, or for a shape its text, which is always inside. */
const aim = ({ x, y, w, h, face: f }) => f ? [x + f.x + f.w / 2, y + f.y + f.h / 2] : [x + w / 2, y + h / 2];
/** The outline of a shape from a point inside it, in one direction; the point itself when it is not met. */
const rim = (r, x, y, dx, dy, last = true) => {
	const t = meet(r.poly, x - r.x, y - r.y, dx, dy, last) ?? 0;
	return [x + dx * t, y + dy * t];
};
const clip = (r, tx, ty) => {
	const [cx, cy] = aim(r), dx = tx - cx, dy = ty - cy;
	if (r.poly) return rim(r, cx, cy, dx, dy);
	const s = Math.min(r.w / 2 / (Math.abs(dx) || 1e-6), r.h / 2 / (Math.abs(dy) || 1e-6), 1);
	return [cx + dx * s, cy + dy * s];
};
const leave = (r, ox, oy, t) => {
	if (r.poly) {
		const [x, y] = aim(r);
		return rim(r, x + ox, y + oy, Math.cos(t), Math.sin(t));
	}
	const hw = r.w / 2, hh = r.h / 2, x = Math.max(6 - hw, Math.min(hw - 6, ox)), y = Math.max(6 - hh, Math.min(hh - 6, oy)), dx = Math.cos(t), dy = Math.sin(t);
	const s = Math.min(Math.abs(dx) < 1e-6 ? 1e400 : ((dx > 0 ? hw : -hw) - x) / dx, Math.abs(dy) < 1e-6 ? 1e400 : ((dy > 0 ? hh : -hh) - y) / dy);
	return [r.x + hw + x + dx * s, r.y + hh + y + dy * s];
};
/** How far a point lies from the outline of a block. */
function offEdge(r, x, y) {
	if (r.poly) {
		let best = 1e400;
		r.poly.forEach(([ax, ay], i) => {
			const [bx, by] = r.poly[(i + 1) % r.poly.length], dx = bx - ax, dy = by - ay, px = x - r.x - ax, py = y - r.y - ay, t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
			best = Math.min(best, Math.hypot(px - t * dx, py - t * dy));
		});
		return best;
	}
	const dx = Math.abs(x - r.x - r.w / 2) - r.w / 2, dy = Math.abs(y - r.y - r.h / 2) - r.h / 2;
	return dx < 0 && dy < 0 ? -Math.max(dx, dy) : Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
}
const headOf = (w) => Math.max(12, 5 + 2.4 * w);
/** The room between a block and the arrow head that points at it. */
const TIP = 6;
/** Where a line with an arrow head stops, short of the block it points at. On a short line it gives up less. */
function shortOf(r, [x, y], [fx, fy], w) {
	const long = Math.hypot(fx - x, fy - y);
	if (!long) return [x, y];
	const gap = TIP + w / 2 + (r.poly ? (r.b.border?.width ?? 0) / 2 : 0), most = Math.min(long / 3, gap * 3, Math.max(0, long - headOf(w))), dx = (fx - x) / long, dy = (fy - y) / long;
	let t = 0;
	for (let i = 0; i < 24 && t < most; i++) {
		const left = gap - offEdge(r, x + dx * t, y + dy * t);
		if (left < .05) break;
		t += left;
	}
	t = Math.min(t, most);
	return [x + dx * t, y + dy * t];
}
const head = (x, y, a, w) => {
	const n = headOf(w);
	return `M${x - n * Math.cos(a - .5)} ${y - n * Math.sin(a - .5)}L${x} ${y}L${x - n * Math.cos(a + .5)} ${y - n * Math.sin(a + .5)}`;
};
/** The point a part `f` of the way along a line. */
function part(line, f) {
	const long = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
	let left = f * long.reduce((a, b) => a + b, 0);
	for (let i = 0; i < long.length; i++) {
		if (left <= long[i] || i === long.length - 1) {
			const t = long[i] ? left / long[i] : 0, [a, b] = [line[i], line[i + 1]];
			return {
				x: a[0] + (b[0] - a[0]) * t,
				y: a[1] + (b[1] - a[1]) * t
			};
		}
		left -= long[i];
	}
	return {
		x: line[0][0],
		y: line[0][1]
	};
}
const made = /* @__PURE__ */ new WeakMap();
/** The same as `within`, for blocks of a layout. */
function lies(map, id, ancestor) {
	for (let r = map.get(id); r; r = map.get(r.b.parent ?? "")) if (r.b.id === ancestor) return true;
	return false;
}
/** Slides the label along its line to a place where it covers no block, and takes that place. */
function labelled({ label }, line, taken) {
	if (!label) return part(line, .5);
	const half = widthOf(label, FONT.k) / 2 + 11, tag = ({ x, y }) => ({
		x: x - half,
		y: y - 12,
		w: 2 * half,
		h: 24
	});
	let at;
	for (const f of [
		.5,
		.42,
		.58,
		.34,
		.66,
		.26,
		.74,
		.18,
		.82,
		.1,
		.9
	]) {
		const spot = part(line, f);
		if (taken.free(tag(spot))) {
			at = spot;
			break;
		}
	}
	at ??= part(line, .5);
	taken.add(tag(at));
	return at;
}
/**
* `root` is the canvas `map` was made for: links with a loose end show only on their own.
* `wanted` leaves out the others, for when only some have moved.
* `was` is what this gave before, for the same canvas: a link whose ends stayed where they were keeps its line.
*/
function edges(board, map, root = null, wanted = () => true, was = []) {
	const shown = (id) => {
		let r = map.get(id);
		while (r && !r.visible) r = map.get(r.b.parent ?? "");
		return r;
	};
	const before = new Map(was.map((e) => [e.link, e])), count = /* @__PURE__ */ new Map(), out = [], taken = new Taken();
	for (const r of map.values()) if (r.visible && (r.face || !r.box)) taken.add(r.face ? {
		...r.face,
		x: r.x + r.face.x,
		y: r.y + r.face.y
	} : r);
	for (const link of board.links) {
		const a = shown(link.from), b = shown(link.to), w = link.width ?? 3;
		let p, q, frame, via = [], n = 0;
		if (a && b) {
			if (a === b) continue;
			const key = [a.b.id, b.b.id].sort().join("|");
			n = count.get(key) || 0;
			count.set(key, n + 1);
		}
		if (!wanted(link)) continue;
		const holds = !!a && !!b && lies(map, b.b.id, a.b.id), held = !!a && !!b && lies(map, a.b.id, b.b.id);
		if (!(a && b) && (!isLoose(link) || canvasOf(board, link) !== root)) continue;
		const old = before.get(link), by = old && made.get(old);
		if (old && by && by.a === a && by.b === b && by.n === n && by.holds === holds && by.held === held) {
			const at = labelled(link, by.line, taken), e = at.x === old.x && at.y === old.y ? old : {
				...old,
				...at
			};
			made.set(e, by);
			out.push(e);
			continue;
		}
		if (a && b) {
			const start = (r) => r.poly ? rim(r, ...aim(r), -1, 0) : [r.x, r.y + r.h / 2], wall = (r, [x, y]) => r.poly ? rim(r, x, y, -1, 0, false) : [r.x, y];
			if (holds) {
				q = start(b);
				p = wall(a, q);
				frame = [p, q];
			} else if (held) {
				p = start(a);
				q = wall(b, p);
				frame = [p, q];
			} else frame = [aim(a), aim(b)];
			via = bendsAt(frame, link.via);
			if (!holds && !held) {
				p = clip(a, ...via[0] ?? aim(b));
				q = clip(b, ...via.at(-1) ?? aim(a));
			}
			p = p;
			q = q;
			if (!via.length) {
				const off = n ? Math.ceil(n / 2) * (n % 2 ? 26 : -26) : 0, t = Math.atan2(q[1] - p[1], q[0] - p[0]);
				const flip = a.b.id > b.b.id ? -1 : 1, ox = -Math.sin(t) * off * flip, oy = Math.cos(t) * off * flip;
				if (off && !holds && !held) {
					p = leave(a, ox, oy, t);
					q = leave(b, ox, oy, t + Math.PI);
				} else {
					p = [p[0] + ox, p[1] + oy];
					q = [q[0] + ox, q[1] + oy];
				}
			}
		} else {
			const at = (r, free) => r ? aim(r) : free ? [free.x, free.y] : null, A = at(a, link.start), B = at(b, link.end);
			if (!A || !B) continue;
			frame = [A, B];
			via = bendsAt(frame, link.via);
			p = a ? clip(a, ...via[0] ?? B) : A;
			q = b ? clip(b, ...via.at(-1) ?? A) : B;
		}
		const P = p, Q = q;
		if (b && link.dir !== "--") q = shortOf(b, Q, via.at(-1) ?? P, w);
		if (a && link.dir === "<->") p = shortOf(a, P, via[0] ?? Q, w);
		const dots = dotsOf(link, frame, p, q);
		const turn = (end, last, pull) => Math.atan2(end.y - last.y - (pull?.[1] ?? 0), end.x - last.x - (pull?.[0] ?? 0)), last = dots.length - 1, line = outline(dots, false);
		let tip = "";
		if (link.dir !== "--") tip += head(...q, turn(dots[last], dots[last - 1], dots[last - 1].out), w);
		if (link.dir === "<->") tip += head(...p, turn(dots[0], dots[1], dots[1].in), w);
		const e = {
			link,
			d: pathThrough(dots, false),
			tip,
			...labelled(link, line, taken),
			a: a?.b.id ?? "",
			b: b?.b.id ?? "",
			dots,
			frame
		};
		made.set(e, {
			a,
			b,
			n,
			holds,
			held,
			line
		});
		out.push(e);
	}
	return out;
}
/** All that is drawn: the blocks, with links that bend or lie loose around them. */
function extent(board, map, root = null) {
	const all = [bounds(map)].filter((b) => b !== null);
	if (board.links.some((l) => l.via || isLoose(l))) for (const { link, dots } of edges(board, map, root)) {
		const { x, y, w, h } = around$1(outline(dots, false)), g = (link.width ?? 3) * 1.5 + 6;
		all.push({
			x: x - g,
			y: y - g,
			w: w + 2 * g,
			h: h + 2 * g
		});
	}
	return all.length ? union(all) : null;
}
// packages/layout/dist/spacing.js
const hits = (a, b, g = 14) => a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;
function clear(bs, sibs, map) {
	const still = bs.filter((b) => !b.shape);
	if (!still.length) return;
	const rect = (s) => {
		const r = map.get(s.id);
		return {
			s,
			x: s.x,
			y: s.y,
			w: r.w,
			h: r.h
		};
	};
	const done = still.map(rect), todo = sibs.filter((s) => !still.includes(s) && !s.shape).map(rect);
	for (let i = 0; i < done.length; i++) for (let j = 0; j < todo.length; j++) {
		const a = done[i], c = todo[j];
		if (!hits(a, c, 13)) continue;
		const [mx, my] = [
			[a.x + a.w + 14 - c.x, 0],
			[a.x - 14 - c.w - c.x, 0],
			[0, a.y + a.h + 14 - c.y],
			[0, a.y - 14 - c.h - c.y]
		].sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]))[0];
		c.x += mx;
		c.y += my;
		for (let hit, n = 0; n < 500 && (hit = done.find((o) => hits(o, c, 13))); n++) if (mx) c.x = mx > 0 ? hit.x + hit.w + 14 : hit.x - 14 - c.w;
		else c.y = my > 0 ? hit.y + hit.h + 14 : hit.y - 14 - c.h;
		todo.splice(j--, 1);
		done.push(c);
	}
	for (const r of done) {
		r.s.x = Math.round(r.x);
		r.s.y = Math.round(r.y);
	}
}
function pullIn(p, sibs) {
	if (!p || p.graph || p.shape) return;
	const dx = Math.min(0, ...sibs.map((s) => s.x)), dy = Math.min(0, ...sibs.map((s) => s.y));
	if (dx || dy) {
		for (const s of sibs) {
			s.x -= dx;
			s.y -= dy;
		}
		p.x += dx;
		p.y += dy;
	}
}
function reflow(board, id) {
	for (let b = find(board, id); b; b = find(board, b.parent)) {
		const sibs = kidsOf(board, b.parent);
		clear([b], sibs, layout(board));
		pullIn(find(board, b.parent), sibs);
	}
}
/** The same for several that were moved together: none of them pushes another. */
function reflowAll(board, ids) {
	for (const [p, bs] of byParent(ids.map((id) => must(board, id)))) {
		const sibs = kidsOf(board, p), map = layout(board);
		if (!keepIn(find(board, p), bs, sibs, map)) clear(bs, sibs, map);
		pullIn(find(board, p), sibs);
		if (p) reflow(board, p);
	}
}
/**
* Finds room for `bs` inside the shape `p` as it is, so that it neither grows nor moves for them: where they are, if what
* they cover can slide away inside it, or else at the nearest free place. False when there is none.
*/
function keepIn(p, bs, sibs, map) {
	const r = p && map.get(p.id);
	if (!isRegion(p) || !r?.open) return false;
	const { w, h } = ownSize(p), poly = outline(stretch(p.shape, w / UNIT, h / UNIT)), text = wordsOf(r.face), box = (b) => {
		const { sx, sy, w, h } = map.get(b.id);
		return {
			x: b.x + sx,
			y: b.y + sy,
			w,
			h
		};
	}, rest = sibs.filter((b) => !bs.includes(b)), others = rest.map(box);
	if (!fitsAsIs(poly, text, others)) return false;
	const was = rest.map(({ x, y }) => ({
		x,
		y
	}));
	clear(bs, sibs, map);
	if (fitsAsIs(poly, text, sibs.map(box))) return true;
	rest.forEach((b, i) => Object.assign(b, was[i]));
	const solid = rest.filter((b) => !b.shape).map(box), by = nearest(6, (x, y) => {
		const mine = bs.map((b) => ({
			b,
			at: {
				...box(b),
				x: box(b).x + x,
				y: box(b).y + y
			}
		}));
		return !mine.some(({ b, at }) => !b.shape && solid.some((o) => hits(o, at, 13))) && fitsAsIs(poly, text, [...others, ...mine.map((m) => m.at)]);
	}, Math.hypot(w, h));
	if (!by) return false;
	for (const b of bs) {
		b.x += by.x;
		b.y += by.y;
	}
	return true;
}
/** The closest spot to 0,0 that is `ok`, looking around it in rings `step` apart and downwards first. */
function nearest(step, ok, far = 4e3) {
	for (let d = 0; d < far; d += step) for (let i = 0; i < (d ? 16 : 1); i++) {
		const a = Math.PI / 2 + i * Math.PI / 8, x = Math.round(d * Math.cos(a)), y = Math.round(d * Math.sin(a));
		if (ok(x, y)) return {
			x,
			y
		};
	}
	return null;
}
function settle(board) {
	const by = new Map(board.blocks.map((b) => [b.id, b])), groups = byParent(board.blocks), depth = (p) => {
		let d = 0;
		for (let b = by.get(p ?? ""); b; b = by.get(b.parent ?? "")) d++;
		return d;
	};
	const levels = [];
	for (const [p, sibs] of groups) (levels[depth(p)] ||= []).push([p, sibs]);
	for (const level of levels.reverse()) {
		const map = layout(board);
		for (const [p, sibs] of level || []) {
			for (const b of [...sibs].sort((a, c) => a.y - c.y || a.x - c.x)) clear([b], sibs, map);
			pullIn(by.get(p ?? ""), sibs);
		}
	}
}
function freeSpot(board, parent, w, h, x, y) {
	const map = layout(board), rs = kidsOf(board, parent).map((b) => {
		const r = map.get(b.id);
		return {
			x: b.x + r.sx,
			y: b.y + r.sy,
			w: r.w,
			h: r.h
		};
	});
	const up = find(board, parent), boxed = up && !up.graph && !up.shape, ok = (px, py) => !(boxed && (px < 0 || py < 0)) && !rs.some((r) => hits(r, {
		x: px,
		y: py,
		w,
		h
	}));
	if (isRegion(up)) {
		const r = map.get(up.id), words = {
			...r.face,
			x: r.face.x + r.sx,
			y: r.face.y + r.sy
		}, at = room(r.poly.map(([px, py]) => [px + r.sx, py + r.sy]), w + 14, h + 14, [...rs, words]);
		rs.push(words);
		x = Math.round(at.x - w / 2);
		y = Math.round(at.y - h / 2);
	}
	const by = nearest(28, (dx, dy) => ok(x + dx, y + dy));
	return {
		x: x + (by?.x ?? 0),
		y: y + (by?.y ?? 0)
	};
}
function arrange(board, parent = null, only = null) {
	order(board, parent, only);
	const map = layout(board), ks = kidsOf(board, parent).filter((k) => !only || only.has(k.id));
	for (const k of ks) {
		k.x -= map.get(k.id).sx;
		k.y -= map.get(k.id).sy;
	}
	if (isRegion(find(board, parent))) seat(board, parent, ks);
}
/** Moves blocks, as they stand to each other, to the roomiest place of the shape they are in. */
function seat(board, id, ks = kidsOf(board, id)) {
	if (!ks.length) return;
	const b = must(board, id), map = layout(board), { w, h } = ownSize(b), x = Math.min(...ks.map((k) => k.x + map.get(k.id).sx)), y = Math.min(...ks.map((k) => k.y + map.get(k.id).sy)), bw = Math.max(...ks.map((k) => k.x + map.get(k.id).sx + map.get(k.id).w)) - x, bh = Math.max(...ks.map((k) => k.y + map.get(k.id).sy + map.get(k.id).h)) - y, at = room(outline(stretch(b.shape, w / UNIT, h / UNIT)), bw, bh);
	for (const k of ks) {
		k.x += Math.round(at.x - bw / 2 - x);
		k.y += Math.round(at.y - bh / 2 - y);
	}
}
function order(board, parent, only) {
	const all = kidsOf(board, parent), ks = only ? all.filter((b) => only.has(b.id)) : all;
	for (const k of ks) if (kidsOf(board, k.id).length) arrange(board, k.id);
	if (!ks.length) return;
	const map = layout(board), at = new Map(ks.map((k, i) => [k.id, i])), n = ks.length, dim = (i) => map.get(ks[i].id);
	const lift = (id) => {
		for (let b = find(board, id); b; b = find(board, b.parent)) if (at.has(b.id)) return at.get(b.id);
		return -1;
	};
	if (board.structure && board.structure !== "free") {
		const links = board.links.map((l) => ({
			a: lift(l.from),
			b: lift(l.to),
			dir: l.dir,
			lw: l.label ? widthOf(l.label, FONT.k) + 22 : 0
		})).filter((l) => l.a >= 0 && l.b >= 0 && l.a !== l.b);
		place(board.structure, n, links, dim, (i) => (ks[i].kind || "").toLowerCase()).forEach((p, i) => {
			ks[i].x = Math.round(p.x);
			ks[i].y = Math.round(p.y);
		});
		return;
	}
	const es = board.links.map((l) => [
		lift(l.from),
		lift(l.to),
		l.dir === "->"
	]).filter(([a, b]) => a >= 0 && b >= 0 && a !== b);
	const rows = [];
	if (es.length) {
		const next = ks.map(() => []), near = ks.map(() => []), state = [], good = [], rank = Array(n).fill(0);
		for (const [a, b, d] of es) {
			near[a].push(b);
			near[b].push(a);
			if (d) next[a].push(b);
		}
		const walk = (a) => {
			state[a] = 1;
			for (const b of next[a]) {
				if (state[b] === 1) continue;
				good.push([a, b]);
				if (!state[b]) walk(b);
			}
			state[a] = 2;
		};
		ks.forEach((_, i) => {
			if (!state[i]) walk(i);
		});
		if (good.length) for (let i = 0, moved = true; i < n && moved; i++) {
			moved = false;
			for (const [a, b] of good) if (rank[b] <= rank[a] && rank[a] < n) {
				rank[b] = rank[a] + 1;
				moved = true;
			}
			for (const [a, b, d] of es) if (!d && rank[a] !== rank[b]) {
				rank[a] = rank[b] = Math.max(rank[a], rank[b]);
				moved = true;
			}
		}
		else {
			const seen = /* @__PURE__ */ new Set();
			ks.forEach((_, s) => {
				if (seen.has(s) || !near[s].length) return;
				seen.add(s);
				const q = [s];
				for (const a of q) for (const b of near[a]) if (!seen.has(b)) {
					seen.add(b);
					rank[b] = rank[a] + 1;
					q.push(b);
				}
			});
		}
		const loose = ks.map((_, i) => i).filter((i) => !near[i].length), top = Math.max(...rank) + 1;
		loose.forEach((i) => rank[i] = top);
		const pos = [];
		for (const r of [...new Set(rank)].sort((a, b) => a - b)) {
			const row = rank.map((v, i) => v === r ? i : -1).filter((i) => i >= 0);
			const key = (i) => {
				const p = near[i].filter((j) => pos[j] != null);
				return p.length ? p.reduce((s, j) => s + pos[j], 0) / p.length : i / n;
			};
			const keys = new Map(row.map((i) => [i, key(i)]));
			row.sort((a, b) => keys.get(a) - keys.get(b));
			for (const i of [...row]) for (const [a, b, d] of es) {
				const j = a === i ? b : b === i ? a : -1;
				if (d || j < 0 || row.indexOf(j) <= row.indexOf(i) + 1) continue;
				row.splice(row.indexOf(j), 1);
				row.splice(row.indexOf(i) + 1, 0, j);
			}
			row.forEach((i, c) => pos[i] = (c + .5) / row.length);
			for (let c = 0; c < row.length; c += 6) rows.push(row.slice(c, c + 6));
		}
	} else {
		const c = Math.ceil(Math.sqrt(n));
		for (let i = 0; i < n; i += c) rows.push(ks.map((_, j) => j).slice(i, i + c));
	}
	const g = es.length ? 64 : 14, widths = rows.map((r) => r.reduce((s, i) => s + dim(i).w + g, -g)), W = Math.max(...widths);
	let y = 0;
	rows.forEach((row, ri) => {
		let x = es.length ? (W - widths[ri]) / 2 : 0;
		for (const i of row) {
			ks[i].x = Math.round(x);
			ks[i].y = Math.round(y);
			x += dim(i).w + g;
		}
		y += Math.max(...row.map((i) => dim(i).h)) + g;
	});
}
// packages/layout/dist/prepare.js
/** Blocks that arrive without positions are arranged, group by group. */
function prepare(b) {
	const lost = b.blocks.filter((x) => x.x == null || x.y == null);
	if (!lost.length) return b;
	const groups = new Set(lost.map((x) => x.parent));
	for (const x of lost) {
		x.x = 0;
		x.y = 0;
	}
	const depth = (id) => {
		let d = 0;
		for (let x = b.blocks.find((k) => k.id === id); x; x = b.blocks.find((k) => k.id === x.parent)) d++;
		return d;
	};
	for (const p of [...groups].sort((a, c) => depth(c) - depth(a))) {
		const ks = kidsOf(b, p), fresh = ks.filter((k) => lost.includes(k)), old = ks.filter((k) => !lost.includes(k)), m = layout(b);
		arrange(b, p, new Set(fresh.map((k) => k.id)));
		if (old.length) {
			const y = Math.max(...old.map((k) => k.y + m.get(k.id).h)) + 28;
			for (const k of fresh) k.y += y;
		}
	}
	settle(b);
	return b;
}
// packages/layout/dist/merge.js
const text = (s) => String(s ?? "").replace(/[ \t]+$/gm, "").trim(), name$1 = (b) => b?.title || "Untitled";
const SHOW = {
	"->": "→",
	"<->": "↔",
	"--": "—"
};
const mentioned = (inc, n) => !inc.given.has(n.id);
function match(board, inc) {
	const map = /* @__PURE__ */ new Map(), taken = /* @__PURE__ */ new Set(), pair = (n, a) => {
		map.set(n.id, a.id);
		taken.add(a.id);
	}, tagged = (n) => inc.given.get(n.id)?.id ?? true;
	const old = new Map(board.blocks.map((b) => [b.id, b])), same = (n, a) => low(name$1(a)) === low(name$1(n));
	for (const n of inc.blocks) {
		const a = mentioned(inc, n) && old.get(n.title);
		if (a && !taken.has(a.id)) pair(n, a);
	}
	for (const n of inc.blocks) {
		const a = old.get(n.id);
		if (a && tagged(n) && same(n, a)) pair(n, a);
	}
	const count = (list, done) => {
		const m = /* @__PURE__ */ new Map();
		for (const b of list) if (!done(b)) m.set(low(name$1(b)), m.has(low(name$1(b))) ? null : b);
		return m;
	};
	const olds = count(board.blocks, (b) => taken.has(b.id)), news = count(inc.blocks, (b) => map.has(b.id));
	for (const [t, n] of news) {
		const a = olds.get(t);
		if (n && a && t !== "untitled") pair(n, a);
	}
	for (const n of inc.blocks) {
		const a = old.get(n.id);
		if (!map.has(n.id) && a && tagged(n) && !taken.has(a.id)) pair(n, a);
	}
	return map;
}
function compare(board, inc) {
	const map = match(board, inc), back = new Map([...map].map(([n, a]) => [a, n])), items = [], add = (group, title, sub, what) => items.push({
		group,
		title,
		sub,
		on: group !== "removed",
		...what
	});
	const news = new Map(inc.blocks.map((b) => [b.id, b])), scopes = (inc.isPart ? inc.blocks.filter((b) => !b.parent) : []).flatMap((b) => map.get(b.id) ?? []), homes = new Set(scopes.map((id) => must(board, id).parent || null)), scope = scopes.length === 1 ? scopes[0] : homes.size === 1 ? [...homes][0] : null;
	if (!inc.isPart) {
		if (inc.name !== "Untitled board" && inc.name !== board.name) add("changed", "Board name", `${board.name} → ${inc.name}`, {
			what: "board",
			set: { name: inc.name }
		});
		if (inc.hasStructure && inc.structure !== board.structure) add("changed", "Structure", `${board.structure} → ${inc.structure}`, {
			what: "board",
			set: { structure: inc.structure }
		});
	}
	for (const p of inc.kinds ?? []) {
		const a = patternOf(board, p.name), says = (k) => k.fields.join(", ") || (styles(k) ? "how it looks" : "no fields"), kind = {
			...p,
			...!p.color && a?.color ? {
				color: a.color,
				...a.linked ? { linked: a.linked } : {}
			} : {},
			...!p.look && a?.look ? { look: a.look } : {},
			...!p.border && a?.border ? { border: a.border } : {},
			...p.tag === void 0 && a?.tag !== void 0 ? { tag: a.tag } : {}
		};
		if (!a) add("added", `Fields of ${p.name}`, says(p), {
			what: "kind",
			kind
		});
		else if (!covers(a, p)) add("changed", `Fields of ${p.name}`, says(a) === says(p) ? "how it looks" : `${says(a)} → ${says(p)}`, {
			what: "kind",
			kind
		});
	}
	for (const s of inc.linkStyles ?? []) {
		const a = styleOf(board, s.name), style = {
			...a,
			...s
		};
		if (!a || STYLE_KEYS.some((k) => style[k] !== a[k])) add(a ? "changed" : "added", `Links called ${s.name}`, "how they look", {
			what: "linkStyle",
			style
		});
	}
	const rules = rulesOf(board);
	for (const n of inc.blocks) {
		const a = find(board, map.get(n.id)), g = inc.given.get(n.id);
		if (!a) {
			add("added", name$1(n), [n.kind, n.parent && "in " + name$1(news.get(n.parent))].filter(Boolean).join(", "), {
				what: "block",
				from: n.id
			});
			continue;
		}
		if (mentioned(inc, n)) continue;
		const set = {}, says = [], lose = (sub, data) => add("removed", `${name$1(a)}: ${sub}`, "", {
			what: "part",
			id: a.id,
			...data
		});
		if (low(name$1(n)) !== low(name$1(a)) || n.title !== a.title && n.title !== "Untitled") {
			set.title = n.title;
			says.push(`renamed to ${name$1(n)}`);
		}
		if (n.kind !== a.kind) {
			if (n.kind) {
				set.kind = n.kind;
				says.push(`kind: ${a.kind || "none"} → ${n.kind}`);
			} else lose("kind", { drop: "kind" });
		}
		if (text(n.note) !== text(a.note)) {
			if (n.note) {
				set.note = n.note;
				says.push(a.note ? "note rewritten" : "note added");
			} else lose("note", { drop: "note" });
		}
		if (n.detail && text(n.detail) !== text(a.detail)) {
			set.detail = n.detail;
			says.push(a.detail ? "hidden note rewritten" : "hidden note added");
		}
		const mine = new Map((a.fields || []).map((f) => [low(f.name), f])), theirs = new Set(n.fields.map((f) => low(f.name)));
		const fs = n.fields.filter((f) => mine.get(low(f.name))?.value !== f.value);
		if (fs.length) {
			set.fields = fs;
			for (const f of fs) {
				const o = mine.get(low(f.name));
				says.push(o ? `${f.name}: ${o.value || "empty"} → ${f.value || "empty"}` : `${f.name}: ${f.value}`);
			}
		}
		for (const [k, f] of mine) if (!theirs.has(k)) lose(f.name, { field: k });
		const now = (r) => {
			if (r.board !== "this") return keyOf(r);
			const block = r.block && (map.get(r.block) ?? (news.has(r.block) ? "\0" + r.block : r.block));
			return keyOf({
				board: board.id,
				block
			});
		};
		const has = new Set(a.refs?.map(keyOf)), kept = new Set(n.refs?.map(now)), refs = n.refs?.filter((r) => !has.has(now(r))) ?? [];
		if (refs.length) {
			set.refs = refs;
			for (const r of refs) says.push(`shortcut to ${r.title}`);
		}
		for (const r of a.refs ?? []) if (!kept.has(keyOf(r))) lose(`shortcut to ${targetOf([board], r)?.b?.title || r.title}`, { ref: keyOf(r) });
		if (n.graph && !a.graph) {
			set.graph = true;
			says.push("becomes a subgraph");
		}
		if (n.entrance && !a.entrance) {
			set.entrance = true;
			says.push("becomes an entrance");
		}
		if (n.list && writeList(n.list) !== writeList(a.list ?? {})) {
			set.list = n.list;
			says.push("live list");
		}
		if (g?.color && n.color !== (follows(rules, a) ? rules.color(a.kind) : a.color)) {
			set.color = n.color;
			if (n.ownColor || follows(rules, a)) set.ownColor = true;
			says.push("colour");
		}
		if (g?.pos && !(inc.isPart && !n.parent && a.parent) && n.x != null && (n.x !== a.x || n.y !== a.y)) {
			set.x = n.x;
			set.y = n.y;
			says.push("position");
		}
		if (g?.size && ((n.w || 0) !== (a.w || 0) || (n.h || 0) !== (a.h || 0))) {
			set.w = n.w;
			set.h = n.h;
			says.push("size");
		}
		if (n.look && n.look !== (a.look ?? rules.look(a.kind) ?? "card")) {
			set.look = n.look;
			says.push(`look: ${n.look}`);
		}
		if (n.border && !sameBorder(n.border, a.border ?? rules.border(a.kind))) {
			set.border = n.border;
			says.push("border");
		}
		if (n.picture && n.picture !== a.picture) {
			set.picture = n.picture;
			says.push("picture");
		}
		if (n.shape && JSON.stringify(n.shape) !== JSON.stringify(a.shape)) {
			set.shape = n.shape;
			says.push("shape");
		}
		const move = (n.parent ? map.get(n.parent) : null) !== (a.parent || null) && !(!n.parent && inc.isPart);
		if (move) says.push(n.parent ? `moved into ${name$1(news.get(n.parent))}` : "moved out to the board");
		if (says.length) add("changed", name$1(a), says.join(", "), {
			what: "block",
			id: a.id,
			from: n.id,
			set,
			move
		});
	}
	const covered = (b) => !inc.isPart || scopes.some((id) => within(board, b.id, id));
	for (const b of board.blocks) if (!back.has(b.id) && covered(b)) add("removed", name$1(b), b.kind, {
		what: "block",
		id: b.id
	});
	const key = (l) => {
		const e = l.dir === "->" ? [l.from, l.to] : [l.from, l.to].sort();
		return JSON.stringify([
			l.dir,
			...e,
			l.label,
			...isLoose(l) ? [
				l.start,
				l.end,
				inc.isPart || l.on
			] : []
		]);
	}, ends = (l) => JSON.stringify([l.from, l.to].sort());
	const there = (l) => ({
		...l,
		from: l.from && (back.get(l.from) ?? "\0" + l.from),
		to: l.to && (back.get(l.to) ?? "\0" + l.to),
		...l.on ? { on: back.get(l.on) ?? "\0" + l.on } : {}
	});
	const drawn = inc.links.some(isLoose);
	const left = board.links.filter((l) => {
		if (isLoose(l)) return drawn;
		const a = must(board, l.from), b = must(board, l.to);
		return covered(a) && covered(b);
	}).map((l) => ({
		l,
		t: there(l)
	}));
	const take = (n, by) => {
		const i = left.findIndex((o) => by(o.t) === by(n));
		return i < 0 ? null : left.splice(i, 1)[0].l;
	};
	const line = (l, get) => `${l.from ? name$1(get(l.from)) : "The map"} ${SHOW[l.dir]} ${l.to ? name$1(get(l.to)) : "the map"}`, inNew = (id) => {
		const n = news.get(id);
		return n && mentioned(inc, n) && find(board, map.get(id)) || n;
	}, inOld = (id) => find(board, id);
	const plainLook = (l) => writeLook({
		...l,
		on: void 0
	});
	const rest = inc.links.filter((n) => {
		const a = take(n, key);
		if (a && writeLook(n) && plainLook(n) !== plainLook(a) && plainLook(n) !== plainLook({
			...a,
			...linkLook(rules, a)
		})) add("changed", line(n, inNew), "look of the link", {
			what: "link",
			id: a.id,
			link: n
		});
		return !a;
	});
	for (const n of rest) {
		const a = !isLoose(n) && take(n, ends);
		if (a) add("changed", line(n, inNew), a.label !== n.label ? `link: ${a.label || "no label"} → ${n.label || "no label"}` : "arrow changed", {
			what: "link",
			id: a.id,
			link: n
		});
		else add("added", line(n, inNew), "link" + (n.label ? ": " + n.label : ""), {
			what: "link",
			link: n
		});
	}
	for (const { l } of left.filter((o) => !inc.isPart || !isLoose(o.l))) add("removed", line(l, inOld), "link" + (l.label ? ": " + l.label : ""), {
		what: "link",
		id: l.id
	});
	if (!inc.isPart && inc.inbox.length) {
		const rest = [...board.inbox];
		for (const t of inc.inbox) {
			const i = rest.indexOf(t);
			if (i >= 0) rest.splice(i, 1);
			else add("added", t, "inbox idea", {
				what: "idea",
				idea: t
			});
		}
		for (const t of rest) add("removed", t, "inbox idea", {
			what: "idea",
			idea: t
		});
	}
	return {
		inc,
		map,
		scope,
		items
	};
}
function apply(board, plan) {
	const { inc, items } = plan, on = items.filter((i) => i.on), is = (g, w) => on.filter((i) => i.group === g && i.what === w), ids = new Map(plan.map), touched = /* @__PURE__ */ new Set(), news = new Map(inc.blocks.map((b) => [b.id, b]));
	const lost = (b) => {
		delete b.x;
		delete b.y;
	};
	for (const i of is("changed", "board")) Object.assign(board, i.set);
	for (const i of [...is("added", "kind"), ...is("changed", "kind")]) setPattern(board, i.kind);
	for (const i of [...is("added", "linkStyle"), ...is("changed", "linkStyle")]) styleLink(board, i.style.name, i.style);
	const fresh = [], pointing = [];
	for (const i of is("added", "block")) {
		const n = news.get(i.from), id = find(board, n.id) || inc.given.get(n.id)?.id === false ? newId(board) : n.id, b = {
			...n,
			id,
			parent: null
		};
		pointing.push(b);
		ids.set(n.id, id);
		board.blocks.push(b);
		fresh.push([b, n]);
	}
	const home = (n) => {
		for (let p = news.get(n.parent ?? ""); p; p = news.get(p.parent ?? "")) {
			const id = ids.get(p.id);
			if (id) return id;
		}
		return inc.isPart && plan.scope ? plan.scope : null;
	};
	const move = (b, to) => {
		if (to !== b.id && !(to && within(board, to, b.id))) b.parent = to;
	};
	for (const [b, n] of fresh) {
		move(b, home(n));
		if (n.x == null || n.y == null || b.parent !== (n.parent ? ids.get(n.parent) : null)) lost(b);
	}
	for (const i of is("changed", "block")) {
		const b = must(board, i.id), { fields, refs, ...set } = i.set;
		Object.assign(b, set);
		if (refs) {
			b.refs = [...b.refs ?? [], ...refs];
			pointing.push(b);
		}
		touched.add(b.id);
		for (const f of fields || []) {
			b.fields ||= [];
			const o = b.fields.find((x) => low(x.name) === low(f.name));
			if (o) o.value = f.value;
			else b.fields.push({ ...f });
		}
		if (i.move) {
			const was = b.parent;
			move(b, home(news.get(i.from)));
			if (b.parent !== was && set.x == null) lost(b);
		}
	}
	for (const i of is("removed", "part")) {
		const b = must(board, i.id);
		if (i.drop) b[i.drop] = "";
		else if (i.ref) setRefs(b, b.refs?.filter((r) => keyOf(r) !== i.ref) ?? []);
		else b.fields = b.fields.filter((f) => low(f.name) !== i.field);
		touched.add(b.id);
	}
	const gone = new Set(is("removed", "block").map((i) => i.id));
	if (gone.size) {
		for (const b of board.blocks) if (!gone.has(b.id) && b.parent && gone.has(b.parent)) {
			let p = b.parent;
			while (p && gone.has(p)) p = find(board, p)?.parent || null;
			b.parent = p;
			lost(b);
		}
		board.blocks = board.blocks.filter((b) => !gone.has(b.id));
	}
	const cut = new Set(is("removed", "link").map((i) => i.id));
	board.links = board.links.filter((l) => !cut.has(l.id) && !goesWith(l, gone));
	const real = (l) => {
		const from = l.from && ids.get(l.from), to = l.to && ids.get(l.to), look = lookOf(l);
		if (isLoose(l)) {
			const on = l.on && ids.get(l.on);
			return l.from && !from || l.to && !to || l.on && !on ? null : {
				...structuredClone(l),
				from,
				to,
				...on ? { on } : {}
			};
		}
		return from && to && from !== to && find(board, from) && find(board, to) ? {
			from,
			to,
			dir: l.dir,
			label: l.label,
			...look
		} : null;
	};
	for (const i of is("changed", "link")) {
		const l = board.links.find((x) => x.id === i.id), n = real(i.link);
		if (l && n) Object.assign(l, n, { id: l.id });
	}
	let c = board.links.length;
	for (const i of is("added", "link")) {
		const n = real(i.link);
		if (!n) continue;
		do
			c++;
		while (board.links.some((l) => l.id === "l" + c));
		board.links.push({
			...n,
			id: "l" + c
		});
	}
	for (const i of is("added", "idea")) board.inbox.push(i.idea);
	for (const i of is("removed", "idea")) {
		const at = board.inbox.indexOf(i.idea);
		if (at >= 0) board.inbox.splice(at, 1);
	}
	const nowhere = (r) => r.board === "this" && !!r.block && news.has(r.block) && !ids.has(r.block);
	for (const b of pointing) setRefs(b, b.refs?.filter((r) => !nowhere(r)) ?? []);
	repoint(board, pointing, (r) => r.board === "this" ? {
		board: board.id,
		block: r.block && (ids.get(r.block) ?? r.block)
	} : null);
	prepare(board);
	for (const id of touched) if (find(board, id)) reflow(board, id);
}
// packages/layout/dist/several.js
/** With everything inside them. */
const insideOf = (board, tops) => new Set(board.blocks.filter((b) => tops.some((t) => within(board, b.id, t))).map((b) => b.id));
/** Around some of the blocks. */
function boxOf(map, ids) {
	const rs = ids.map((id) => map.get(id)).filter((r) => !!r);
	return rs.length ? union(rs) : null;
}
/** Arrows with loose ends that belong to the blocks: tied to one of them, or lying among several. */
function arrowsWith(board, map, root, tops) {
	const out = /* @__PURE__ */ new Set();
	if (!tops.length || !board.links.some(isLoose)) return out;
	const all = insideOf(board, tops), area = tops.length > 1 ? boxOf(map, tops) : null;
	for (const e of edges(board, map, root)) {
		const l = e.link;
		if (!isLoose(l) || canvasOf(board, l) !== root) continue;
		if (l.from || l.to) {
			if (all.has(l.from || l.to)) out.add(l.id);
		} else if (area && e.dots.every((d) => d.x >= area.x && d.x <= area.x + area.w && d.y >= area.y && d.y <= area.y + area.h)) out.add(l.id);
	}
	return out;
}
/** Puts blocks into another, or on the canvas, standing to each other as they did. `at`: where their corner goes. */
function putInto(b, map, tops, parent, at) {
	const from = boxOf(map, tops);
	for (const id of tops) {
		const it = must(b, id), r = map.get(id);
		it.parent = parent;
		it.x = Math.round(at.x + r.x - r.sx - from.x);
		it.y = Math.round(at.y + r.y - r.sy - from.y);
	}
}
/** Returns how many blocks went. */
function removeAll(b, map, root, tops) {
	const gone = insideOf(b, tops), along = arrowsWith(b, map, root, tops);
	b.blocks = b.blocks.filter((x) => !gone.has(x.id));
	b.links = b.links.filter((l) => !along.has(l.id) && !goesWith(l, gone));
	return gone.size;
}
/** Into one block, or on the canvas `root`, in a free place. */
function placeAll(b, map, root, tops, parent) {
	const box = boxOf(map, tops), rest = {
		...b,
		blocks: b.blocks.filter((k) => !tops.includes(k.id))
	}, at = parent === root ? box : {
		x: 0,
		y: 0
	};
	putInto(b, map, tops, parent, freeSpot(rest, parent, box.w, box.h, at.x, at.y));
	reflowAll(b, tops);
}
// packages/layout/dist/svg.js
const INK = "#211d2e", SIGNS = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;"
};
const safe = (s) => s.replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g, "").replace(/[&<>"]/g, (c) => SIGNS[c]);
const tag = (name, has, inside = "") => `<${name}${Object.entries(has).filter(([, v]) => v !== void 0).map(([k, v]) => ` ${k}="${typeof v === "number" ? Math.round(v * 10) / 10 : safe(v)}"`).join("")}${inside ? `>${inside}</${name}>` : "/>"}`;
/** `middle` centres it on x; y is its middle. */
const words = (s, x, y, font, fill, middle = false) => {
	const [, weight, size, family] = font.match(/^(\d+) (\d+)px (.*)$/);
	return tag("text", {
		x,
		y: y + +size * .35,
		"font-weight": weight,
		"font-size": size,
		"font-family": family,
		fill,
		"text-anchor": middle ? "middle" : void 0
	}, safe(s));
};
/** Null when there is nothing to draw. Blocks need positions (`prepare`), and colours of a theme come with `themed`. */
function toSVG(board, root = null) {
	const map = layout(board, root), box = extent(board, map, root);
	if (!box) return null;
	const out = [];
	const draw = (r) => {
		const col = hexOf(r.b.color), fx = r.x + (r.face?.x ?? 0), fy = r.y + (r.face?.y ?? 0), ink = r.box || r.look === "label" ? INK : inkOn(r.b.color), middle = r.look === "portrait";
		const body = (has) => out.push(r.b.shape ? tag("path", {
			d: shapePath(r.b.shape, r.w, r.h, r.x, r.y),
			...has
		}) : tag("rect", {
			x: r.x,
			y: r.y,
			width: r.w,
			height: r.h,
			rx: 12,
			...has
		}));
		if (r.box) {
			body({ fill: "#fff" });
			body({
				fill: col,
				"fill-opacity": "0.24",
				...!r.b.border && {
					stroke: col,
					"stroke-width": 2
				}
			});
		} else if (r.look !== "label") body({ fill: col });
		if (r.pic) {
			const { x, y, w, h } = r.pic;
			out.push(tag("rect", {
				x: r.x + x,
				y: r.y + y,
				width: w,
				height: h,
				fill: "#fff",
				"fill-opacity": "0.6"
			}), tag("path", {
				d: faceless(r.x + x, r.y + y, w, h),
				fill: col
			}));
		}
		if (r.b.border) {
			const { width, color } = r.b.border;
			body({
				fill: "none",
				stroke: color ? hexOf(color) : INK,
				"stroke-width": width,
				"stroke-dasharray": borderDash(r.b.border) || void 0
			});
		}
		const text = (ls, y, lh, font) => ls.forEach((l, i) => out.push(words(l, middle ? fx + r.w / 2 : fx + 14, fy + y + lh * (i + .5), font, ink, middle)));
		text(r.title, r.titleY, r.lh, r.look === "label" ? FONT.l : FONT.t);
		text(r.kind, r.kindY, 18, FONT.k);
		text(r.rows, r.rowsY, 19, FONT.f);
		text(r.note, r.noteY, 19, FONT.n);
		for (const { text, x, y, head } of r.listed?.lines ?? []) out.push(words(text, fx + 14 + x, fy + r.listed.y + y + 13, head ? FONT.f : FONT.n, ink));
		let x = fx + 14;
		const y = fy + r.marksY + 3;
		if (r.marks.includes("more")) {
			for (let i = 0; i < 3; i++, x += 6) out.push(tag("circle", {
				cx: x + 2,
				cy: y,
				r: 2,
				fill: ink
			}));
			x += 4;
		}
		if (r.marks.includes("refs")) {
			out.push(tag("path", {
				d: REF_MARK,
				transform: `translate(${x} ${y - 4.5})`,
				fill: "none",
				stroke: ink,
				"stroke-width": 1.5
			}));
			x += 13;
		}
		if (r.marks.includes("hidden")) out.push(tag("circle", {
			cx: x + 3,
			cy: y,
			r: 2.5,
			fill: "none",
			stroke: ink,
			"stroke-width": 1.5
		}));
		for (const m of r.mini?.rects ?? []) {
			const has = {
				fill: hexOf(m.color),
				stroke: INK,
				"stroke-width": 1
			}, [x, y] = [fx + 14 + m.x, fy + r.mini.y + m.y];
			out.push(m.shape ? tag("path", {
				d: shapePath(m.shape, m.w, m.h, x, y),
				...has
			}) : tag("rect", {
				x,
				y,
				width: m.w,
				height: m.h,
				rx: 3,
				...has
			}));
		}
	};
	const rs = [...map.values()].filter((r) => r.visible).sort((a, b) => a.depth - b.depth), es = edges(board, map, root);
	rs.filter((r) => r.box || r.b.shape).forEach(draw);
	for (const { link, d, tip } of es) {
		const w = link.width ?? 2.5, has = {
			fill: "none",
			stroke: link.color ? hexOf(link.color) : INK,
			"stroke-width": w,
			"stroke-linecap": "round",
			"stroke-linejoin": "round"
		};
		out.push(tag("path", {
			d,
			...has,
			"stroke-dasharray": dashOf(link.line, w) || void 0
		}));
		if (tip) out.push(tag("path", {
			d: tip,
			...has
		}));
	}
	rs.filter((r) => !r.box && !r.b.shape).forEach(draw);
	for (const { link, x, y } of es) if (link.label) {
		const w = widthOf(link.label, FONT.k) + 18;
		out.push(tag("rect", {
			x: x - w / 2,
			y: y - 11,
			width: w,
			height: 22,
			rx: 11,
			fill: "#fff",
			stroke: INK,
			"stroke-width": 1.5
		}), words(link.label, x, y, FONT.k, INK, true));
	}
	const [x, y, w, h] = [
		box.x - 32,
		box.y - 32,
		box.w + 64,
		box.h + 64
	].map(Math.round);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}">
${tag("rect", {
		x,
		y,
		width: w,
		height: h,
		fill: "#fff"
	})}
${out.join("\n")}
</svg>
`;
}
// packages/cli/src/review.ts
/** More than this on one canvas is hard to take in, */
const MANY = 30, 
/** a longer name takes more than three lines on a card, */
LINES = 3, 
/** and a longer label covers what is around it. */
LABEL = 30, 
/** A canvas this wide and more than twice as wide as high shrinks to nothing on a phone. */
WIDE = 1800;
/** Whether a line from `a` to `b` goes through a box. */
function through([ax, ay], [bx, by], { x, y, w, h }) {
	let from = 0, to = 1;
	for (const [at, by_, low, high] of [[
		ax,
		bx - ax,
		x,
		x + w
	], [
		ay,
		by - ay,
		y,
		y + h
	]]) {
		if (!by_) {
			if (at <= low || at >= high) return false;
			continue;
		}
		const [s, t] = [(low - at) / by_, (high - at) / by_].sort((p, q) => p - q);
		from = Math.max(from, s);
		to = Math.min(to, t);
	}
	return from < to;
}
const side = ([ax, ay], [bx, by], [cx, cy]) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
const pieces = (line) => line.slice(1).map((p, i) => [line[i], p]);
/** One line for each thing to look at. The board needs positions. */
function review(board) {
	const said = [], name = (b) => `[${b.id}] ${b.title || "Untitled"}`, called = (l) => `${l.link.from} ${l.link.dir} ${l.link.to}`;
	for (const top of [null, ...board.blocks.filter((b) => b.graph)]) {
		const root = top?.id ?? null, where = top ? `inside ${name(top)}` : "on the board";
		if (top && !kidsOf(board, root).length) {
			said.push(`${name(top)} is a subgraph with nothing inside`);
			continue;
		}
		const map = layout(board, root), shown = [...map.values()].filter((r) => r.visible);
		if (!shown.length) continue;
		if (shown.length > MANY) said.push(`${shown.length} blocks are in sight ${where}: put parts that belong together into a [subgraph]`);
		const right = Math.max(...shown.map((r) => r.x + r.w)) - Math.min(...shown.map((r) => r.x)), down = Math.max(...shown.map((r) => r.y + r.h)) - Math.min(...shown.map((r) => r.y));
		if (right > WIDE && right > 2 * down) said.push(`it is ${Math.round(right)} wide and only ${Math.round(down)} high ${where}: split or nest wide rows`);
		for (const r of shown) if (r.title.length > LINES) said.push(`${name(r.b)} has a long name: move part of it to a note`);
		const lines = edges(board, map, root).map((e) => ({
			e,
			parts: pieces(outline(e.dots, false))
		}));
		const apart = (r, id) => !within(board, id, r.b.id) && !within(board, r.b.id, id);
		for (const { e, parts } of lines) {
			const behind = shown.filter((r) => apart(r, e.a) && apart(r, e.b) && !shown.some((o) => o !== r && within(board, r.b.id, o.b.id) && apart(o, e.a) && apart(o, e.b)) && parts.some(([a, b]) => through(a, b, {
				x: r.x + 4,
				y: r.y + 4,
				w: r.w - 8,
				h: r.h - 8
			})));
			if (behind.length) said.push(`the link ${called(e)} runs behind ${behind.map((r) => name(r.b)).join(", ")}`);
		}
		const cards = shown.filter((r) => !r.box && !r.b.shape), over = (a, b, by) => a.x + a.w > b.x + by && b.x + b.w > a.x + by && a.y + a.h > b.y + by && b.y + b.h > a.y + by;
		shown.forEach((a, i) => {
			for (const b of shown.slice(i + 1)) if (!a.b.shape && !b.b.shape && apart(a, b.b.id) && over(a, b, 0)) said.push(`${name(a.b)} and ${name(b.b)} lie over each other`);
		});
		const tags = lines.filter(({ e }) => e.link.label).map(({ e }) => {
			const half = widthOf(e.link.label, FONT.k) / 2 + 9;
			return {
				e,
				x: e.x - half,
				y: e.y - 11,
				w: 2 * half,
				h: 22
			};
		});
		tags.forEach((a, i) => {
			const its = `the label "${a.e.link.label}" (${called(a.e)})`, on = cards.find((r) => over(a, r, 5));
			if (on) said.push(`${its} covers part of ${name(on.b)}`);
			for (const b of tags.slice(i + 1)) if (over(a, b, 5)) said.push(`${its} and "${b.e.link.label}" (${called(b.e)}) overlap`);
		});
		let n = 0;
		lines.forEach((a, i) => {
			for (const b of lines.slice(i + 1)) if (a.parts.some(([p, q]) => b.parts.some(([r, s]) => cross(p, q, r, s)))) n++;
		});
		if (n > 3 && n > lines.length / 5) said.push(`links cross ${n} times ${where}`);
	}
	const twice = /* @__PURE__ */ new Set();
	for (const l of board.links) {
		if (l.label.length > LABEL) said.push(`the link ${l.from} ${l.dir} ${l.to} has a long label: "${l.label}"`);
		const key = [
			l.from,
			l.dir,
			l.to,
			low(l.label)
		].join("|");
		if (twice.has(key)) said.push(`the link ${l.from} ${l.dir} ${l.to} is there twice`);
		twice.add(key);
	}
	if (board.structure === "flow" || board.structure === "states") {
		const into = /* @__PURE__ */ new Set(), any = /* @__PURE__ */ new Set();
		for (const l of board.links) {
			any.add(l.from).add(l.to);
			if (l.dir !== "<->") into.add(l.to);
			else into.add(l.from).add(l.to);
		}
		const start = (b) => /^(start|initial|begin)\b/i.test(b.kind) || !!b.entrance;
		const lost = board.blocks.filter((b) => any.has(b.id)).filter((b) => !start(b) && !into.has(b.id) && !board.blocks.some((k) => into.has(k.id) && within(board, k.id, b.id)));
		for (const b of lost) said.push(`nothing leads to ${name(b)}: link it, or give it the kind start`);
		const alone = board.blocks.filter((b) => !b.list && !board.blocks.some((k) => any.has(k.id) && (within(board, k.id, b.id) || k.id === b.parent)));
		for (const b of alone) if (!b.parent || board.blocks.some((k) => k.parent === b.parent && any.has(k.id))) said.push(`${name(b)} is not linked to anything`);
	}
	return said;
}
// packages/cli/src/commands.ts
const name = (b) => `[${b.id}] ${b.title || "Untitled"}`;
/** `status=open`, `status!=done`, `owner` for any value, and `!owner` for none. */
function condition(said) {
	const [, no, field, not, value] = said.match(/^(!?)([^=!]+)(?:(!?)=(.*))?$/) ?? [];
	if (!field?.trim()) throw new Stop(`"${said}" is not a condition. Write status=open, status!=done, owner or !owner.`);
	return {
		field: field.trim(),
		...value && { value },
		...(no || not) && { not: true }
	};
}
/** `name=value`, one or more. */
function fill(b, said) {
	for (const s of said) {
		const at = s.indexOf("=");
		if (at < 1) throw new Stop(`"${s}" is not a field. Write name=value.`);
		const field = s.slice(0, at).trim(), value = s.slice(at + 1).trim(), has = b.fields.find((f) => low(f.name) === low(field));
		if (has) has.value = value;
		else if (value) setValue(b, "f:" + field, value);
		else b.fields.push({
			name: field,
			value
		});
	}
}
function describe(board, b, said) {
	const kind = said.one("kind"), note = said.one("note");
	if (kind !== void 0) {
		b.kind = kind.trim();
		followKind(board, b);
	}
	if (note !== void 0) b.note = note.replace(/\\n/g, "\n");
}
const looksOf = (said) => {
	const [kind, show, group, sort] = [
		"kind",
		"show",
		"group",
		"sort"
	].map(said.one), where = said.many("where").map(condition);
	if (sort && sort !== "name" && sort !== "shown") throw new Stop("--sort is name or shown.");
	return {
		...kind && { kind },
		...where.length && { where },
		...show && { show },
		...group && { group },
		...sort && { sort }
	};
};
/** Edits a file, and says what was done. */
function edit(world, said, fn) {
	const file = openToChange(world, said.words[0]), did = fn(file);
	if (file.placed) prepare(file.board);
	world.tell(saveBoard(world, file) ? did : "Nothing to change.");
}
/** Writes the board, or a subgraph of it, as a picture, and says how large that is. */
function draw(world, board, to, said, all = false) {
	const root = said === void 0 ? void 0 : blockOf(board, said), top = root ? name(root) : "The board", shown = themed(prepare(board)), write = (file, id) => {
		const svg = toSVG(shown, id);
		if (!svg) return false;
		const [, w, h] = svg.match(/ width="(\d+)" height="(\d+)"/);
		world.write(file, svg);
		world.tell(`Wrote ${file}, ${w} by ${h}`);
		return true;
	};
	if (root && !root.graph) throw new Stop(`${top} is not a subgraph, so it is drawn with the board.`);
	if (!write(to, root?.id)) throw new Stop(`${top} has no blocks to draw.`);
	if (all) {
		for (const b of board.blocks) if (b.graph) write(to.replace(/\.svg$/i, `-${b.id}.svg`), b.id);
	}
}
const DIRECTIONS = [["two-way", "<->"], ["plain", "--"]];
const arrow = (said) => DIRECTIONS.find(([o]) => said.has(o))?.[1] ?? "->";
const says = {
	"kind=": "its kind",
	"note=": "its note; \\n starts a new line"
};
const COMMANDS = {
	show: {
		use: "FILE [BLOCK]",
		about: "Print a board, or one block with all inside it, with the ids of its blocks.",
		options: { json: "as JSON" },
		words: [1, 2],
		run(said, world) {
			const { board } = openBoard(world, said.words[0]), it = part$1(board, said.words[1] ? blockOf(board, said.words[1]).id : null);
			world.print((said.has("json") ? toJSON(it, { layout: false }) : toMarkdown(it)).trimEnd());
		}
	},
	find: {
		use: "TEXT FILE...",
		about: "Find text in names, kinds, fields, notes, links and ideas.",
		words: [2, 1e400],
		run({ words: [text, ...files] }, world) {
			let n = 0;
			for (const f of files) for (const { hits } of search([openBoard(world, f).board], text, HERE)) for (const h of hits) {
				n++;
				const where = [h.path, h.text].filter(Boolean).join(", ");
				world.print((files.length > 1 ? f + ": " : "") + (h.what === "block" ? `[${h.id}] ` : "") + h.title + (where && ` (${where})`));
			}
			return n > 0;
		}
	},
	list: {
		use: "FILE...",
		about: "List blocks that meet conditions, as a live list does.",
		options: {
			"kind=": "only of this kind",
			"where=": "status=open, status!=done, owner (has one) or !owner; may be repeated",
			"in=": "only inside this block",
			"show=": "a field to show beside each name",
			"group=": "a field to group by",
			"sort=": "name or shown"
		},
		words: [1, 1e400],
		run(said, world) {
			const inside = said.one("in"), list = looksOf(said);
			const all = said.words.flatMap((f) => {
				const { board } = openBoard(world, f);
				return listed(board, inside ? {
					id: blockOf(board, inside).id,
					list: {
						...list,
						from: "inside"
					}
				} : {
					id: "",
					list
				}).map((x) => ({
					...x,
					line: `[${x.b.id}] ${entry(board, x)}`,
					f
				}));
			});
			for (const g of grouped(all)) {
				if (list.group) world.print(groupName(list, g.name) + ":");
				for (const x of g.entries) world.print((list.group ? "  " : "") + (said.words.length > 1 ? x.f + ": " : "") + x.line);
			}
			return all.length > 0;
		}
	},
	add: {
		use: "FILE TITLE [name=value...]",
		about: "Add a block.",
		options: {
			...says,
			"in=": "the block to put it in",
			"from=": "a block to link it from",
			"label=": "what that link says"
		},
		words: [2, 1e400],
		run: (said, world) => edit(world, said, ({ board }) => {
			const [, title, ...fields] = said.words, [up, from] = [said.one("in"), said.one("from")].map((s) => s === void 0 ? null : blockOf(board, s).id), b = blank(newId(board), {
				title,
				parent: up
			});
			delete b.x;
			delete b.y;
			describe(board, b, said);
			fill(b, fields);
			board.blocks.push(b);
			if (from) board.links.push({
				id: nextLinkId(board.links),
				from,
				to: b.id,
				dir: "->",
				label: said.one("label") ?? ""
			});
			return `Added ${name(b)}`;
		})
	},
	set: {
		use: "FILE BLOCK [name=value...]",
		about: "Change a block and its fields.",
		options: {
			"title=": "its name",
			...says,
			"drop=": "a field to take away; may be repeated"
		},
		words: [2, 1e400],
		run: (said, world) => edit(world, said, ({ board }) => {
			const b = blockOf(board, said.words[1]), gone = said.many("drop").map(low);
			b.title = said.one("title") ?? b.title;
			describe(board, b, said);
			fill(b, said.words.slice(2));
			b.fields = b.fields.filter((f) => !gone.includes(low(f.name)));
			return `Changed ${name(b)}`;
		})
	},
	move: {
		use: "FILE BLOCK",
		about: "Put a block into another, or out on the board.",
		options: { "in=": "the block it goes into; without it, the block goes on the board" },
		words: [2, 2],
		run: (said, world) => edit(world, said, ({ board, placed }) => {
			const b = blockOf(board, said.words[1]), to = said.one("in"), up = to === void 0 ? null : blockOf(board, to);
			if (up && within(board, up.id, b.id)) throw new Stop("A block cannot go into itself.");
			if (b.parent !== (up?.id ?? null)) {
				if (placed) placeAll(prepare(board), layout(board), null, [b.id], up?.id ?? null);
				else b.parent = up?.id ?? null;
			}
			return `Moved ${name(b)} ${up ? "into " + name(up) : "onto the board"}`;
		})
	},
	remove: {
		use: "FILE BLOCK",
		about: "Remove a block with all inside it, and its links.",
		words: [2, 2],
		run: (said, world) => edit(world, said, ({ board }) => {
			const b = blockOf(board, said.words[1]), n = removeAll(board, layout(prepare(structuredClone(board))), null, [b.id]) - 1;
			return `Removed ${name(b)}${n ? ` and ${n} inside it` : ""}`;
		})
	},
	link: {
		use: "FILE FROM TO",
		about: "Link two blocks, or change the link they have.",
		options: {
			"label=": "what the link says",
			"two-way": "an arrow at both ends",
			plain: "no arrow"
		},
		words: [3, 3],
		run: (said, world) => edit(world, said, ({ board }) => {
			const [a, b] = said.words.slice(1).map((s) => blockOf(board, s)), label = said.one("label");
			if (a === b) throw new Stop("A block cannot be linked to itself.");
			const has = board.links.filter((l) => l.from === a.id && l.to === b.id);
			const it = has.find((l) => label === void 0 || low(l.label) === low(label)) ?? has.find((l) => !l.label);
			if (it) Object.assign(it, {
				dir: arrow(said),
				label: label ?? it.label
			});
			else board.links.push({
				id: nextLinkId(board.links),
				from: a.id,
				to: b.id,
				dir: arrow(said),
				label: label ?? ""
			});
			return `Linked ${name(a)} ${arrow(said)} ${name(b)}`;
		})
	},
	unlink: {
		use: "FILE FROM TO",
		about: "Remove the links between two blocks.",
		options: { "label=": "only those that say this" },
		words: [3, 3],
		run: (said, world) => edit(world, said, ({ board }) => {
			const [a, b] = said.words.slice(1).map((s) => blockOf(board, s)), label = said.one("label"), was = board.links.length;
			board.links = board.links.filter((l) => !(l.from === a.id && l.to === b.id || l.from === b.id && l.to === a.id) || label !== void 0 && low(l.label) !== low(label));
			return `Removed ${was - board.links.length} between ${name(a)} and ${name(b)}`;
		})
	},
	merge: {
		use: "FILE CHANGED",
		about: "Take the changes in another file, such as an AI’s reply, into a board. Blocks keep their places.",
		options: {
			delete: "also remove what the other file does not have",
			"dry-run": "only say what would change"
		},
		words: [2, 2],
		run(said, world) {
			const file = openToChange(world, said.words[0]), plan = compare(file.board, openBoard(world, said.words[1]).parsed), on = (i) => i.group !== "removed" || said.has("delete");
			for (const i of plan.items) world.tell(`${!on(i) ? "missing, kept" : i.group}: ${i.title}${i.sub && ` (${i.sub})`}`);
			const items = plan.items.filter(on).map((i) => ({
				...i,
				on: true
			}));
			if (!items.length) world.tell("Nothing to change.");
			if (said.has("dry-run")) return;
			if (items.length) apply(file.board, {
				...plan,
				items
			});
			saveBoard(world, file);
		}
	},
	convert: {
		use: "FILE NEW",
		about: "Write a board to a new file: .md, .json, .csv (blocks), .links.csv, .mmd (Mermaid) or .svg (a picture).",
		options: {
			content: "leave out positions and looks",
			"in=": "the subgraph to draw as a picture; without it, the board itself",
			all: "with a picture: also one of every subgraph, as NEW-ID.svg"
		},
		words: [2, 2],
		run(said, world) {
			const [from, to] = said.words, { board, placed } = openBoard(world, from), content = said.has("content"), root = said.one("in");
			if (/\.svg$/i.test(to)) {
				draw(world, board, to, root, said.has("all"));
				return;
			}
			if (root !== void 0 || said.has("all")) throw new Stop("--in and --all are only for a picture, .svg.");
			const text = /\.links\.csv$/i.test(to) ? "﻿" + toLinksCSV(board) : /\.csv$/i.test(to) ? "﻿" + toBlocksCSV(board) : /\.mmd$/i.test(to) ? toMermaid(board) : /\.(md|json)$/i.test(to) ? fileText(board, to, {
				layout: placed && !content,
				theme: !content,
				pictures: !content
			}) : null;
			if (text === null) throw new Stop("The new file has to end in .md, .json, .csv, .links.csv, .mmd or .svg.");
			world.write(to, text);
			world.tell(`Wrote ${to}`);
		}
	},
	check: {
		use: "FILE...",
		about: "Say whether files can be read as boards, and what in them leads nowhere.",
		words: [1, 1e400],
		run({ words }, world) {
			let fine = true;
			for (const f of words) {
				const bad = [];
				try {
					const { board, parsed } = openBoard(world, f);
					for (const b of board.blocks) {
						if (!parsed.given.has(b.id)) bad.push(`a link names "${b.title}", which is not among the blocks`);
						for (const r of b.refs ?? []) if (r.board === "this" && r.block && !find(board, r.block)) bad.push(`${name(b)} points to ${r.block}, which is not there`);
					}
					if (!bad.length) world.print(`${f}: ${board.blocks.length} blocks, ${board.links.length} links`);
				} catch (e) {
					if (!(e instanceof Stop)) throw e;
					bad.push(e.message);
				}
				for (const b of bad) world.print(`${f}: ${b}`);
				fine &&= !bad.length;
			}
			return fine;
		}
	},
	review: {
		use: "FILE",
		about: "Lay a board out as the app does, and say what makes it hard to read.",
		words: [1, 1],
		run(said, world) {
			const { board } = openBoard(world, said.words[0]), found = review(prepare(board));
			for (const line of found) world.print(line);
			if (!found.length) world.print("Nothing stands out.");
		}
	},
	guide: {
		use: "",
		about: "Print how the Markdown format works, for an AI that is to write a board.",
		words: [0, 0],
		run: (_, world) => world.print(GUIDE)
	}
};
// packages/cli/src/index.ts
const optionsOf = (c) => Object.entries(c.options ?? {}).map(([o, about]) => [
	o.replace("=", ""),
	o.endsWith("="),
	about
]);
function helpOf(name, c) {
	const all = optionsOf(c).map(([o, value, about]) => [`  --${o}${value ? " ..." : ""}`, about]), wide = Math.max(0, ...all.map(([o]) => o.length));
	return [
		`mindmapper ${name} ${c.use}`.trimEnd(),
		c.about,
		...all.map(([o, about]) => `${o.padEnd(wide)}  ${about}`)
	].join("\n");
}
const help = () => [
	"Works on Mindmapper boards in files, Markdown or JSON.",
	"",
	...Object.entries(COMMANDS).map(([n, c]) => `  ${`${n} ${c.use}`.padEnd(34)}${c.about}`),
	"",
	"A BLOCK is an id, or a name that only one block has. \"-\" as a FILE reads what is piped in.",
	"\"mindmapper help COMMAND\" lists the options of a command."
].join("\n");
/** Runs one command. Returns 0 when all is well, 1 when nothing was found or something is wrong, 2 for a wrong command. */
function run(argv, world, complain) {
	const [name = "help", ...rest] = argv, command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : void 0;
	if (/^(help|--help|-h)$/.test(name)) {
		const about = rest[0] && Object.hasOwn(COMMANDS, rest[0]) ? rest[0] : null;
		world.print(about ? helpOf(about, COMMANDS[about]) : help());
		return 0;
	}
	if (!command) {
		complain(`There is no command "${name}". "mindmapper help" lists them.`);
		return 2;
	}
	let typed;
	try {
		typed = parseArgs({
			args: rest,
			allowPositionals: true,
			options: {
				help: {
					type: "boolean",
					short: "h"
				},
				...Object.fromEntries(optionsOf(command).map(([o, value]) => [o, {
					type: value ? "string" : "boolean",
					multiple: true
				}]))
			}
		});
	} catch (e) {
		complain(`${e.message}\n\n${helpOf(name, command)}`);
		return 2;
	}
	const values = typed.values, words = typed.positionals, many = (o) => values[o] ?? [];
	if (values.help) {
		world.print(helpOf(name, command));
		return 0;
	}
	if (words.length < command.words[0] || words.length > command.words[1]) {
		complain(helpOf(name, command));
		return 2;
	}
	try {
		return command.run({
			words,
			many,
			one: (o) => many(o).at(-1),
			has: (o) => o in values
		}, world) === false ? 1 : 0;
	} catch (e) {
		if (!(e instanceof Stop)) throw e;
		complain(e.message);
		return 1;
	}
}
// packages/cli/src/main.ts
const WHY = {
	ENOENT: "is not there",
	EISDIR: "is a folder",
	EACCES: "may not be opened"
};
const trying = (name, fn) => {
	try {
		return fn();
	} catch (e) {
		const { code = "", message } = e;
		throw new Stop(`${name} ${WHY[code] ?? `cannot be used: ${message}`}.`);
	}
};
process.stdout.on("error", (e) => process.exit(e.code === "EPIPE" ? 0 : 1));
process.exitCode = run(process.argv.slice(2), {
	read: (name) => trying(name, () => readFileSync(name === "-" ? 0 : name, "utf8")),
	write: (name, text) => name === "-" ? void process.stdout.write(text) : trying(name, () => writeFileSync(name, text)),
	print: (text) => console.log(text),
	tell: (text) => process.argv.includes("-") ? console.error(text) : console.log(text)
}, (text) => console.error(text));
export {};
