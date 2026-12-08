"""DaaD's Arabic must load after every app that ships Arabic. This only reports a wrong order, it never reorders."""

from pathlib import Path

import frappe

MUST_LOAD_BEFORE_DAAD = ("frappe", "erpnext", "hrms")
ARABIC_FILES = ("translations/ar.csv", "locale/ar.po")


def ships_arabic(app):
	"""True when the app carries its own Arabic file, which would override DaaD if it loads later."""
	try:
		root = Path(frappe.get_app_path(app))
	except Exception:
		return False
	return any((root / name).exists() for name in ARABIC_FILES)


def check_load_order():
	"""Warn in the Error Log and the console when an app that ships Arabic loads after DaaD."""
	apps = frappe.get_installed_apps()
	if "daad" not in apps:
		return None

	after_daad = apps[apps.index("daad") + 1 :]
	late = [app for app in after_daad if app in MUST_LOAD_BEFORE_DAAD or ships_arabic(app)]
	if not late:
		return None

	message = (
		f"DaaD loads before {', '.join(late)}, so their Arabic overrides DaaD's. "
		f"Installed order: {', '.join(apps)}. Move daad after them in Installed Applications, "
		"or move their Arabic into DaaD. DaaD did not change the order."
	)
	frappe.log_error(title="DaaD load order", message=message)
	print(f"WARNING: {message}")
	return message
