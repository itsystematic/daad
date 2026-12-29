// Arabic for the texts the CRM and frappe-ui print without __().
//
// The texts are not listed here. They are the entries of daad/locale/ar.po with `msgctxt "CRM"`, and
// nothing else is touched. An entry can hold placeholders: "Uploading {0}%".
// Month and day names are translated too, but only in a text that is a date and nothing else.
const CONTEXT = ":CRM";
const ATTRIBUTES = ["title", "placeholder", "aria-label", "alt", "data-placeholder"];
// What people write, and code.
const SKIP =
	"script, style, textarea, pre, code, .ProseMirror, .prose, .prose-f, .cm-editor, [contenteditable='true']";

const DATE_WORDS = {
	January: "يناير", February: "فبراير", March: "مارس", April: "أبريل", May: "مايو", June: "يونيو",
	July: "يوليو", August: "أغسطس", September: "سبتمبر", October: "أكتوبر", November: "نوفمبر",
	December: "ديسمبر",
	Jan: "يناير", Feb: "فبراير", Mar: "مارس", Apr: "أبريل", Jun: "يونيو", Jul: "يوليو", Aug: "أغسطس",
	Sep: "سبتمبر", Sept: "سبتمبر", Oct: "أكتوبر", Nov: "نوفمبر", Dec: "ديسمبر",
	Saturday: "السبت", Sunday: "الأحد", Monday: "الاثنين", Tuesday: "الثلاثاء", Wednesday: "الأربعاء",
	Thursday: "الخميس", Friday: "الجمعة",
	Sat: "السبت", Sun: "الأحد", Mon: "الاثنين", Tue: "الثلاثاء", Wed: "الأربعاء", Thu: "الخميس",
	Fri: "الجمعة",
	Today: "اليوم", Tomorrow: "غدًا", Yesterday: "أمس", at: "في", to: "إلى",
	AM: "ص", PM: "م", am: "ص", pm: "م",
};
const WORD = /[A-Za-z]+/g;
const HAS_LATIN = /[A-Za-z]/;
const HAS_ARABIC = /[\u0600-\u06FF]/;

let exact = null;
let patterns = [];

function load() {
	if (exact) return true;
	const messages = window.translated_messages;
	// Set by daad/crm_page.py after the page's own messages, so everything is there.
	if (!messages || !window.daad_crm_replaced) return false;
	// Arabic the server already translated with the CRM's own wording: "منظمة" for "Organization".
	exact = new Map(Object.entries(window.daad_crm_replaced));
	for (const key in messages) {
		if (!key.endsWith(CONTEXT)) continue;
		const text = key.slice(0, -CONTEXT.length);
		if (/\{\d+\}/.test(text)) patterns.push(toPattern(text, messages[key]));
		else exact.set(text, messages[key]);
	}
	// The most literal pattern first: "Could not invite {0}." before "{0} of {1}".
	patterns.sort((a, b) => b.weight - a.weight);
	return true;
}

function toPattern(text, translation) {
	const order = [];
	const source = text
		.split(/(\{\d+\})/)
		.map((part) => {
			const slot = part.match(/^\{(\d+)\}$/);
			if (!slot) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			order.push(slot[1]);
			return "(.+?)";
		})
		.join("");
	const weight = text.replace(/\{\d+\}/g, "").replace(/[^A-Za-z]/g, "").length;
	return { weight, regex: new RegExp(`^${source}$`), fill };

	function fill(values) {
		values = values.map((value) => exact.get(value) || window.translated_messages[value] || value);
		// "Add {0}..." and "{0} of {1}" say too little to be sure the text is not something a person
		// wrote, so what fills them has to be a number or a word DaaD knows.
		if (weight < 12 && !values.every((value) => /^[\d.,:/%+-]+$/.test(value) || HAS_ARABIC.test(value))) {
			return null;
		}
		return translation.replace(/\{(\d+)\}/g, (_, n) => values[order.indexOf(n)] ?? "");
	}
}

// A chart measures and draws the same few texts thousands of times.
const cache = new Map();

function translate(text) {
	if (text.length > 400 || !load()) return text;
	if (!cache.has(text)) {
		if (cache.size > 5000) cache.clear();
		const translation = translateWords(text) || text;
		cache.set(text, HAS_ARABIC.test(translation) ? polish(translation) : translation);
	}
	return cache.get(text);
}

// The length of a call: "1h 5m 30s".
const DURATION = /^\d+[hms](?: \d+[hms])*$/;
const DURATION_UNITS = { h: "س", m: "د", s: "ث" };

function translateWords(text) {
	if (DURATION.test(text)) return text.replace(/[hms]/g, (unit) => ` ${DURATION_UNITS[unit]}`);
	const found = exact.get(text) || exact.get(text.replace(/\s+/g, " "));
	if (found) return found;
	for (const { regex, fill } of patterns) {
		const match = text.match(regex);
		const filled = match && fill(match.slice(1));
		if (filled) return filled;
	}
	return HAS_LATIN.test(text) ? translateDate(text) : null;
}

// "Dec 24, Thursday" and "Dec 24, 2026": Arabic says "الخميس، 24 ديسمبر" and "24 ديسمبر 2026".
const MONTH_THEN_DAY = /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*) (\d{1,2})\b(?!:)(?:,(?= \d{4}))?/;
const DATE_THEN_WEEKDAY = /^(\d{1,2} [A-Za-z]+), ([A-Z][a-z]+day)$/;

function translateDate(text) {
	if (text.length > 60 || !/\d/.test(text)) return null;
	const words = text.match(WORD);
	if (!words || !words.every((word) => Object.hasOwn(DATE_WORDS, word))) return null;
	return text
		.replace(MONTH_THEN_DAY, "$2 $1")
		.replace(DATE_THEN_WEEKDAY, "$2, $1")
		.replace(WORD, (word) => DATE_WORDS[word])
		.replace(/,/g, "،");
}

// Arabic counts "يومين", "3 أيام", "11 يومًا". A translation with one placeholder holds one form only.
const UNITS = [
	["ثانية", "ثانيتين", "ثوانٍ", "ثانية"],
	["دقيقة", "دقيقتين", "دقائق", "دقيقة"],
	["ساعة", "ساعتين", "ساعات", "ساعة"],
	["يوم", "يومين", "أيام", "يومًا"],
	["أسبوع", "أسبوعين", "أسابيع", "أسبوعًا"],
	["شهر", "شهرين", "أشهر", "شهرًا"],
	["سنة", "سنتين", "سنوات", "سنة"],
];
const PERIOD = /^(قبل |خلال |منذ |متأخر )?(\d+) ([\u0600-\u06FF]+)$/;
const MONTH_IN_ARABIC = /\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b/g;

// "فتح Lead": the type of the record is filled in as the system names it.
const OPEN_RECORD = /^(فتح|عرض) ([A-Za-z ]+)$/;

function polish(text) {
	const period = text.match(PERIOD);
	const unit = period && UNITS.find((forms) => forms.includes(period[3].replace("اً", "ًا")));
	if (unit) return (period[1] || "") + countUnit(period[1], Number(period[2]), unit);
	const [, verb, name] = text.match(OPEN_RECORD) || [];
	if (exact.has(name)) return `${verb} ${exact.get(name)}`;
	return text
		.replace(MONTH_IN_ARABIC, (_, day, month) => `${day} ${DATE_WORDS[month]}`)
		.replace(/^((?:صباح|مساء) الخير), /, "$1، ");
}

function countUnit(prefix, number, [one, two, few, many]) {
	if (number === 1) return prefix ? one : `1 ${one}`;
	if (number === 2) return two;
	const rest = number % 100;
	if (rest >= 3 && rest <= 10) return `${number} ${few}`;
	return `${number} ${rest >= 11 ? many : one}`;
}

// "+966 50 000 0000" keeps its order inside a right-to-left line.
const PHONE = /^\+\d[\d\s()-]{5,}$/;

function translateText(node) {
	const value = node.nodeValue;
	const text = value.trim();
	if (!text || !node.parentElement || node.parentElement.closest(SKIP)) return;
	if (PHONE.test(text)) return node.parentElement.classList.add("daad-ltr");
	// An axis of a chart can hold the month alone.
	const isAxis = node.parentElement instanceof SVGTextElement;
	const translation = (isAxis && DATE_WORDS[text]) || translate(text);
	if (translation !== text) node.nodeValue = value.replace(text, () => translation);
}

// "إضافة Deal Owner...": the sentence went through __(), the name of the field did not.
function translateLabel(text) {
	if (!HAS_ARABIC.test(text)) return text;
	return text.replace(/[A-Za-z][A-Za-z ]*[A-Za-z]/g, (words) => exact.get(words) || words);
}

function translateAttributes(element) {
	for (const name of ATTRIBUTES) {
		const value = element.getAttribute(name);
		if (!value) continue;
		const translation = translateLabel(translate(value.trim()));
		if (translation !== value) element.setAttribute(name, translation);
	}
}

function translateTree(root) {
	if (root.nodeType === Node.TEXT_NODE) return translateText(root);
	if (root.nodeType !== Node.ELEMENT_NODE) return;
	translateAttributes(root);
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
	while (walker.nextNode()) {
		const node = walker.currentNode;
		if (node.nodeType === Node.TEXT_NODE) translateText(node);
		else translateAttributes(node);
	}
}

// "Leads - List": each part of the tab title is a text of its own.
function translateTitle() {
	const title = document.title
		.split(" - ")
		.map((part) => translate(part.trim()))
		.join(" - ");
	if (title !== document.title) document.title = title;
}

function start() {
	if (!load()) return;
	translateTree(document.body);
	translateTitle();
	new MutationObserver((changes) => {
		for (const { type, target, addedNodes } of changes) {
			if (target.nodeName === "TITLE" || target.parentNode?.nodeName === "TITLE") translateTitle();
			else if (type === "characterData") translateText(target);
			else if (type === "attributes") translateAttributes(target);
			else addedNodes.forEach(translateTree);
		}
	}).observe(document.documentElement, {
		childList: true,
		subtree: true,
		characterData: true,
		attributes: true,
		attributeFilter: ATTRIBUTES,
	});
}

// The app's own script is a module: it runs after the page is parsed and before this event.
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();

// Charts write their text on a canvas, where there is no element to translate.
const canvas = CanvasRenderingContext2D.prototype;
for (const name of ["fillText", "strokeText", "measureText"]) {
	const draw = canvas[name];
	canvas[name] = function (text, ...rest) {
		return draw.call(this, translate(String(text)), ...rest);
	};
}
