"""Build and optionally email the once-daily operations summary."""
import os
import smtplib
import ssl
from datetime import date, datetime, timedelta, timezone
from email.message import EmailMessage
from html import escape
from typing import Any

from app.data.cache import get_data_cache
from app.services.operations import build_operations_status
from app.services.settings import OperationsSettings, get_settings


class SummaryDeliveryError(RuntimeError):
    pass


def summary_range(
    settings: OperationsSettings,
) -> tuple[date | None, date | None]:
    snapshot = get_data_cache().get()
    days = snapshot.derived_sales.get("analytics", {}).get("bills_by_date", {})
    known = [day for day in days if day is not None]
    if not known:
        return None, None
    end = max(known)
    return end - timedelta(days=settings.alert_window_days - 1), end


def _smtp_configuration() -> dict[str, Any]:
    raw_port = os.getenv("TNM_SMTP_PORT", "587")
    try:
        port = int(raw_port)
    except ValueError as exc:
        raise SummaryDeliveryError("TNM_SMTP_PORT must be an integer.") from exc
    if not 1 <= port <= 65535:
        raise SummaryDeliveryError("TNM_SMTP_PORT must be between 1 and 65535.")
    security = os.getenv("TNM_SMTP_SECURITY", "auto").strip().lower()
    if security not in {"auto", "starttls", "ssl"}:
        raise SummaryDeliveryError("TNM_SMTP_SECURITY must be auto, starttls, or ssl.")
    return {
        "host": os.getenv("TNM_SMTP_HOST", "").strip(),
        "port": port,
        "username": os.getenv("TNM_SMTP_USERNAME", ""),
        "password": os.getenv("TNM_SMTP_PASSWORD", ""),
        "from": os.getenv("TNM_SMTP_FROM", "").strip()
        or os.getenv("TNM_SMTP_USERNAME", "").strip(),
        "security": security,
    }


def _summary_text(summary: dict[str, Any]) -> str:
    metrics = summary["metrics"]
    alerts = summary["alerts"]
    targets = summary["targets"]
    period = summary["date_range"]
    lines = [
        "TNM daily operations summary",
        f"Period: {period['start_date'] or 'all dates'} to {period['end_date'] or 'latest'}",
        "",
        f"Collected revenue: INR {float(metrics['collected_revenue']):,.2f}",
        f"Matched product revenue: INR {float(metrics['matched_product_revenue']):,.2f}",
        f"Recorded item profit: INR {float(metrics['recorded_item_profit']):,.2f}",
        f"Bills: {metrics['bill_count']:,}",
        f"Units sold: {float(metrics['units_sold']):,.2f}",
        "",
        "Targets:",
    ]
    for target in targets:
        actual = target["actual"]
        value = "unavailable" if actual is None else (
            f"{actual:,.2f}%" if target["unit"] == "percent"
            else f"INR {actual:,.2f}"
        )
        goal = (
            f"{target['target']:,.2f}%" if target["unit"] == "percent"
            else f"INR {target['target']:,.2f}"
        )
        lines.append(f"- {target['label']}: {value} / {goal} ({target['status']})")
    lines.extend(["", f"Alerts: {alerts['summary']['total']} total"])
    for alert in alerts["alerts"][:20]:
        lines.append(f"- [{alert['severity'].upper()}] {alert['message']}")
    remaining = alerts["summary"]["total"] - min(len(alerts["alerts"]), 20)
    if remaining > 0:
        lines.append(f"- and {remaining} more in the dashboard alerts panel.")
    lines.extend([
        "",
        "Recorded item profit is historical BillItems.Profit, not net profit.",
        "Full overheads are not recorded, so net profit remains unavailable.",
    ])
    return "\n".join(lines)


def _summary_html(summary: dict[str, Any]) -> str:
    metrics = summary["metrics"]
    period = summary["date_range"]
    alert_items = "".join(
        f"<li>[{row['severity'].upper()}] {escape(row['message'])}</li>"
        for row in summary["alerts"]["alerts"][:20]
    ) or "<li>No active alerts.</li>"
    target_items = "".join(
        "<li>"
        + escape(row["label"]) + ": "
        + ("unavailable" if row["actual"] is None else f"{row['actual']:,.2f}")
        + ("%" if row["unit"] == "percent" else " INR")
        + f" / {row['target']:,.2f}"
        + ("%" if row["unit"] == "percent" else " INR")
        + f" — {escape(row['status'])}</li>"
        for row in summary["targets"]
    )
    return f"""<!doctype html><html><body>
<h1>TNM daily operations summary</h1>
<p>{escape(str(period['start_date']))} to {escape(str(period['end_date']))}</p>
<ul>
<li>Collected revenue: INR {float(metrics['collected_revenue']):,.2f}</li>
<li>Matched product revenue: INR {float(metrics['matched_product_revenue']):,.2f}</li>
<li>Recorded item profit: INR {float(metrics['recorded_item_profit']):,.2f}</li>
<li>Bills: {metrics['bill_count']:,}; units sold: {float(metrics['units_sold']):,.2f}</li>
</ul><h2>Targets</h2><ul>{target_items}</ul>
<h2>Alerts ({summary['alerts']['summary']['total']})</h2><ul>{alert_items}</ul>
<p>Recorded item profit is historical, not net profit. Full overheads are not recorded.</p>
</body></html>"""


def _deliver(summary: dict[str, Any], recipients: list[str]) -> dict[str, Any]:
    config = _smtp_configuration()
    if not recipients:
        return {"status": "not_configured", "reason": "no_recipients", "sent": 0}
    if not config["host"] or not config["from"]:
        return {
            "status": "not_configured",
            "reason": "smtp_not_configured",
            "sent": 0,
        }
    message = EmailMessage()
    message["Subject"] = "TNM daily operations summary"
    message["From"] = config["from"]
    message["To"] = ", ".join(recipients)
    message.set_content(_summary_text(summary))
    message.add_alternative(_summary_html(summary), subtype="html")
    try:
        if config["security"] == "ssl" or (
            config["security"] == "auto" and config["port"] == 465
        ):
            client = smtplib.SMTP_SSL(
                config["host"], config["port"], context=ssl.create_default_context(),
                timeout=20,
            )
        else:
            client = smtplib.SMTP(config["host"], config["port"], timeout=20)
        with client:
            if config["security"] == "starttls" or (
                config["security"] == "auto" and config["port"] != 465
            ):
                client.starttls(context=ssl.create_default_context())
            if config["username"]:
                client.login(config["username"], config["password"])
            client.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        raise SummaryDeliveryError("The daily summary email could not be delivered.") from exc
    return {"status": "sent", "reason": None, "sent": len(recipients)}


def build_daily_summary(
    settings: OperationsSettings | None = None,
    *,
    send: bool = True,
) -> dict[str, Any]:
    settings = settings or get_settings()[0]
    start, end = summary_range(settings)
    summary = build_operations_status(start, end, settings)
    delivery = (
        _deliver(summary, settings.daily_summary_recipients)
        if send else {"status": "preview", "reason": None, "sent": 0}
    )
    if delivery["status"] == "not_configured":
        raise SummaryDeliveryError(
            "Daily summary delivery is not configured. Set summary recipients "
            "and the TNM_SMTP_* environment variables."
        )
    summary.update({
        "kind": "daily_operations_summary",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "delivery": delivery,
    })
    return summary
