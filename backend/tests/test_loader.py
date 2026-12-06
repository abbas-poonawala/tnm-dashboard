from unittest import TestCase
from unittest.mock import patch

from app.data.loader import load_dataset
from app.services.sales import EXPECTED_HEADERS
from app.services.suppliers import MAPPING_HEADERS, SUPPLIER_HEADERS


class _Request:
    def __init__(self, result):
        self._result = result

    def execute(self):
        return self._result


class _FakeSheetsService:
    def __init__(self):
        self.calls = []
        self._current_workbook = None

    def spreadsheets(self):
        return self

    def get(self, *, spreadsheetId, fields):
        workbook = {
            "hooks-id": "hooks",
            "supplier-id": "supplier",
            "godown-id": "godown",
        }[spreadsheetId]
        self.calls.append(("metadata", workbook, fields))
        names = {
            "hooks": ["Registry", "Aster", "Dewdrop"],
            "godown": ["Dewdrop"],
        }.get(workbook, [])
        return _Request({
            "sheets": [
                {"properties": {"title": name}}
                for name in names
            ],
        })

    def values(self):
        return self

    def batchGet(
        self,
        *,
        spreadsheetId,
        ranges,
        majorDimension,
        valueRenderOption,
    ):
        if majorDimension != "ROWS" or valueRenderOption != "FORMATTED_VALUE":
            raise AssertionError("Unexpected Google Sheets batchGet options.")

        workbook = {
            "hooks-id": "hooks",
            "supplier-id": "supplier",
            "godown-id": "godown",
        }[spreadsheetId]
        self.calls.append(("batch_get", workbook, list(ranges)))

        if workbook == "hooks" and ranges == ["'Registry'!A1:E"]:
            values = [[
                ["Category", "Sub Category", "Item", "Tab Name", "Packet Size"],
                ["Fabric", "Cotton", "Aster", "Aster", "6"],
                ["Fabric", "Cotton", "Dewdrop", "Dewdrop", "6"],
            ]]
        elif workbook == "hooks":
            values = [self._hooks_range(range_name) for range_name in ranges]
        elif workbook == "supplier":
            values = [
                [list(SUPPLIER_HEADERS)],
                [list(MAPPING_HEADERS)],
            ]
        else:
            values = [
                [["Shade"]],
                [["ORIGINAL NUMBERS"]],
            ]

        return _Request({
            "valueRanges": [{"values": value} for value in values],
        })

    @staticmethod
    def _hooks_range(range_name):
        tab_name = range_name.split("!", 1)[0].strip("'")
        if tab_name in EXPECTED_HEADERS:
            return [EXPECTED_HEADERS[tab_name]]
        headers = [
            "Barcode ID",
            "Shade / Variant",
            "Hook Stock",
            "Cash Price",
            "GPay Price",
            "Last Updated",
            "Alerts",
            "UpIND",
            "UpPACK",
            "Bhiwandi",
            "Weekly Sale",
            "Monthly Sale",
            "Rate %",
        ]
        if range_name.endswith("!A1:J1"):
            return [headers[:10]]

        column_range = range_name.split("!", 1)[1]
        column_name = column_range.split("2:", 1)[0]
        column_index = 0
        for character in column_name:
            column_index = column_index * 26 + ord(character) - ord("A") + 1
        column_index -= 1
        values = [
            "B-1", "001", "3", "100", "110", "today", "",
            "1", "0", "2", "999", "888", "77",
        ]
        return [[values[column_index]]]


class LoaderTests(TestCase):
    def test_full_refresh_batches_workbooks_and_restricts_godown_access(self):
        service = _FakeSheetsService()
        with (
            patch("app.data.loader.get_sheets_service", return_value=service),
            patch(
                "app.data.loader.get_workbook_id",
                side_effect=lambda name: f"{name}-id",
            ),
        ):
            snapshot = load_dataset()

        batch_calls = [
            call for call in service.calls if call[0] == "batch_get"
        ]
        hooks_batch_calls = [
            call for call in batch_calls if call[1] == "hooks"
        ]
        supplier_batch_calls = [
            call for call in batch_calls if call[1] == "supplier"
        ]
        godown_batch_calls = [
            call for call in batch_calls if call[1] == "godown"
        ]

        self.assertEqual(len(hooks_batch_calls), 3)
        self.assertEqual(len(supplier_batch_calls), 1)
        self.assertEqual(len(godown_batch_calls), 1)
        self.assertEqual(snapshot.request_count, 7)
        self.assertEqual(
            snapshot.request_counts,
            {
                "hooks.metadata": 1,
                "hooks.batch_get": 3,
                "supplier.batch_get": 1,
                "godown.metadata": 1,
                "godown.batch_get": 1,
            },
        )
        self.assertEqual(
            godown_batch_calls[0][2],
            ["'Dewdrop'!A2:A", "'Dewdrop'!F2:F"],
        )
        inventory_ranges = hooks_batch_calls[-1][2]
        self.assertFalse(any(
            range_name in inventory_ranges
            for range_name in (
                "'Aster'!K2:K",
                "'Aster'!L2:L",
                "'Dewdrop'!K2:K",
                "'Dewdrop'!L2:L",
            )
        ))
        self.assertIn("'Aster'!J2:J", inventory_ranges)
        self.assertFalse(any(call[1] == "loft" for call in service.calls))
        self.assertTrue(snapshot.catalog["products"])

    def test_refresh_without_dewdrop_skips_godown_workbook(self):
        service = _FakeSheetsService()
        original_batch_get = service.batchGet

        def batch_get_without_dewdrop(
            *,
            spreadsheetId,
            ranges,
            majorDimension,
            valueRenderOption,
        ):
            if spreadsheetId == "hooks-id" and ranges == ["'Registry'!A1:E"]:
                return _Request({
                    "valueRanges": [{
                        "values": [
                            ["Category", "Sub Category", "Item", "Tab Name", "Packet Size"],
                            ["Fabric", "Cotton", "Aster", "Aster", "6"],
                        ],
                    }],
                })
            return original_batch_get(
                spreadsheetId=spreadsheetId,
                ranges=ranges,
                majorDimension=majorDimension,
                valueRenderOption=valueRenderOption,
            )

        service.batchGet = batch_get_without_dewdrop
        with (
            patch("app.data.loader.get_sheets_service", return_value=service),
            patch(
                "app.data.loader.get_workbook_id",
                side_effect=lambda name: f"{name}-id",
            ),
        ):
            snapshot = load_dataset()

        self.assertEqual(snapshot.request_count, 5)
        self.assertFalse(any(call[1] == "godown" for call in service.calls))


class _IncomingLogService(_FakeSheetsService):
    def get(self, *, spreadsheetId, fields):
        response = super().get(spreadsheetId=spreadsheetId, fields=fields)
        if spreadsheetId == "hooks-id":
            response._result["sheets"].append({"properties": {"title": "Incoming Log"}})
        return response

    @staticmethod
    def _hooks_range(range_name):
        if range_name.startswith("'Incoming Log'!"):
            return [
                ["Timestamp", "Request ID", "Item", "Shade", "Barcode", "Qty", "Old Stock", "New Stock", "Restock Marked"],
                ["6/12/2026 2:19:04 am", "c8ab", "Dewdrop", "1", "DDP-0001", "1", "4", "5", "No"],
            ]
        return _FakeSheetsService._hooks_range(range_name)


class IncomingLogLoaderTests(TestCase):
    def test_incoming_log_is_read_in_the_existing_batch_with_nine_columns(self):
        service = _IncomingLogService()
        with (
            patch("app.data.loader.get_sheets_service", return_value=service),
            patch("app.data.loader.get_workbook_id", side_effect=lambda name: f"{name}-id"),
        ):
            snapshot = load_dataset()

        hooks_batches = [c for c in service.calls if c[0] == "batch_get" and c[1] == "hooks"]
        self.assertEqual(len(hooks_batches), 3)  # no extra request for the log
        self.assertIn("'Incoming Log'!A1:I", hooks_batches[1][2])
        self.assertEqual(len(snapshot.incoming_log), 1)
        self.assertEqual(snapshot.incoming_log[0]["oldstock"], "4")
