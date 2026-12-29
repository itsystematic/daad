"""Arabic and the Almarai font for the Frappe CRM pages (/crm and /crm-form).

The CRM is a Vue app with its own HTML page, so `app_include_js` and `app_include_css` never reach it.
This `after_request` hook adds DaaD's CRM bundles to that page. For Arabic users it also makes DaaD's
Arabic win over the CRM's own, whatever the order the apps were installed in.

Entries in `locale/ar.po` with `msgctxt "CRM"` do two jobs on these pages:

- they replace the entry without a context, for words that mean something else in the CRM;
- they are the only texts `daad_crm.bundle.js` translates on screen, where the page prints English
  without calling `__()`.
"""

import json
import re
from functools import lru_cache

import frappe
from frappe.gettext.translate import get_mo_path, get_translations_from_mo
from frappe.translate import get_all_translations, get_user_translations
from frappe.utils.jinja_globals import bundled_asset

CRM_CONTEXT = ":CRM"
GOOGLE_FONTS = re.compile(r"<link[^>]+//fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*")


def extend_crm_page(response=None, request=None):
	"""Add DaaD's font, script and Arabic to a CRM page. Runs after every request, so leave early."""
	if response is None or request is None or not is_crm_page(request.path):
		return
	if response.status_code != 200 or response.mimetype != "text/html" or response.direct_passthrough:
		return

	html = response.get_data(as_text=True)
	if "</head>" not in html or "daad_crm" in html:
		return

	response.set_data(extend_html(html, frappe.local.lang))


def is_crm_page(path: str) -> bool:
	return path == "/crm" or path.startswith(("/crm/", "/crm-form/"))


def extend_html(html: str, lang: str) -> str:
	# The public form loads its font from Google. DaaD's fonts come from this server.
	html = GOOGLE_FONTS.sub("", html)
	head = f'<link rel="stylesheet" href="{bundled_asset("daad_crm.bundle.css", rtl=False)}">'
	if not is_arabic(lang):
		return html.replace("</head>", head + "</head>", 1)

	head += f'<script src="{bundled_asset("daad_crm.bundle.js")}"></script>'
	html = html.replace('lang="en"', 'lang="ar" dir="rtl"', 1).replace("</head>", head + "</head>", 1)

	# After the page's own boot data, which is the last script of the body.
	messages, replaced = get_crm_messages(lang, has_messages="translated_messages" in html)
	body, end, rest = html.rpartition("</body>")
	return (
		f"{body}<script>window.translated_messages = "
		f"Object.assign(window.translated_messages || {{}}, {as_script(messages)});"
		f"window.daad_crm_replaced = {as_script(replaced)};</script>{end}{rest}"
	)


def as_script(data: dict) -> str:
	return json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")


def is_arabic(lang: str | None) -> bool:
	return (lang or "").split("-")[0] == "ar"


@lru_cache(maxsize=1)
def read_daad(modified: float) -> dict[str, str]:
	"""Keep DaaD's compiled Arabic in memory until the next build: reading it takes half a second."""
	return get_translations_from_mo("ar", "daad")


def get_crm_messages(lang: str, has_messages: bool = True) -> tuple[dict[str, str], dict[str, str]]:
	"""Return DaaD's Arabic that the page would not show by itself, and the Arabic it takes the place of.

	The second one is for labels the server has already translated, such as the columns of a list.
	The site's own Translation records win over both. The public form has no messages to begin with.
	"""
	mo_file = get_mo_path("daad", "ar")
	daad = read_daad(mo_file.stat().st_mtime) if mo_file.exists() else {}
	loaded = get_all_translations(lang)
	own = get_user_translations(lang) or {}

	messages = {key: value for key, value in daad.items() if key not in own and loaded.get(key) != value}
	for key, value in daad.items():
		text = key.removesuffix(CRM_CONTEXT)
		if text == key or text in own:
			continue
		messages[text] = value
		if not has_messages:
			messages[key] = value

	return messages, get_replaced(messages, loaded)


def get_replaced(messages: dict[str, str], loaded: dict[str, str]) -> dict[str, str]:
	"""Map each old Arabic to the new one, unless two texts share the old one and now differ."""
	new_values = {}
	for key, old in loaded.items():
		if not key.endswith(CRM_CONTEXT):
			new_values.setdefault(old, set()).add(messages.get(key, old))

	return {old: new.pop() for old, new in new_values.items() if len(new) == 1 and old not in new}
