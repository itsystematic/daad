// Right to left for the CRM.
//
// frappe-ui follows `<html dir="rtl">` in its charts, tabs and menus, but the CRM's stylesheets name
// the sides: `ml-2`, `left-0`, `text-left`. This swaps the two sides inside the loaded stylesheets, so
// order and specificity stay as the CRM built them, and a new CRM release needs no new file here.
const PAIRS = [
	["margin-left", "margin-right"],
	["padding-left", "padding-right"],
	["left", "right"],
	["border-left-width", "border-right-width"],
	["border-left-style", "border-right-style"],
	["border-left-color", "border-right-color"],
	["border-top-left-radius", "border-top-right-radius"],
	["border-bottom-left-radius", "border-bottom-right-radius"],
	["scroll-margin-left", "scroll-margin-right"],
	["scroll-padding-left", "scroll-padding-right"],
];
const SIDES = { left: "right", right: "left" };
// Rules that already know the direction, and libraries that place things by the left edge themselves.
const KEEP = /\[dir|:dir\(|\.leaflet|\.vue-flow|\.cm-|\.cropper/;

function swap(style, first, second) {
	const a = style.getPropertyValue(first);
	const b = style.getPropertyValue(second);
	if (a === b) return;
	const priority = [style.getPropertyPriority(first), style.getPropertyPriority(second)];
	if (b) style.setProperty(first, b, priority[1]);
	else style.removeProperty(first);
	if (a) style.setProperty(second, a, priority[0]);
	else style.removeProperty(second);
}

function flipRule(rule) {
	const { style } = rule;
	for (const [first, second] of PAIRS) swap(style, first, second);
	for (const name of ["text-align", "float", "clear"]) {
		const side = SIDES[style.getPropertyValue(name)];
		if (side) style.setProperty(name, side, style.getPropertyPriority(name));
	}
	const background = style.getPropertyValue("background-position-x");
	if (/left|right/.test(background)) {
		style.setProperty("background-position-x", background.replace(/left|right/g, (side) => SIDES[side]));
	}
	const shift = style.getPropertyValue("--tw-translate-x").trim();
	if (/^-?[\d.]+(px|rem|em|%)$/.test(shift) && parseFloat(shift)) {
		style.setProperty("--tw-translate-x", shift.startsWith("-") ? shift.slice(1) : `-${shift}`);
	}
}

function flipRules(rules) {
	for (const rule of rules) {
		if (rule instanceof CSSStyleRule) {
			if (!KEEP.test(rule.selectorText)) flipRule(rule);
		} else if (rule.cssRules && !(rule instanceof CSSKeyframesRule)) flipRules(rule.cssRules);
	}
}

const done = new WeakSet();

// The public form keeps its styles inside the page.
function isFromCrm({ href }) {
	return href ? href.includes("/assets/crm/") : location.pathname.startsWith("/crm-form/");
}

function flipSheets() {
	for (const sheet of document.styleSheets) {
		if (done.has(sheet) || !isFromCrm(sheet)) continue;
		done.add(sheet);
		flipRules(sheet.cssRules);
	}
}

// Menus, lists and dialogs open with their own `dir="ltr"`, the default of the library behind them.
const OPENED_LTR = '[dir="ltr"]:is([role], [data-state], [data-orientation])';

function turnOpened(changes) {
	for (const { addedNodes } of changes) {
		for (const node of addedNodes) {
			if (node.nodeType !== Node.ELEMENT_NODE) continue;
			if (node.matches(OPENED_LTR)) node.dir = "rtl";
			for (const child of node.querySelectorAll(OPENED_LTR)) child.dir = "rtl";
		}
	}
}

if (document.documentElement.dir === "rtl") {
	flipSheets();
	new MutationObserver(turnOpened).observe(document.documentElement, { childList: true, subtree: true });
	// The CRM loads the stylesheet of a page when the page is opened. `load` does not bubble.
	document.addEventListener("load", (event) => event.target.nodeName === "LINK" && flipSheets(), true);
}
