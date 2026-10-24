from __future__ import annotations

import streamlit as st

from tnm_dashboard.auth import authenticate
from tnm_dashboard.config import load_config
from tnm_dashboard.data_access import InventoryRepository
from tnm_dashboard.demo_data import demo_rows

st.set_page_config(page_title="TNM Stock Dashboard", page_icon="📦", layout="wide")

config = load_config()
if not authenticate(config):
    st.stop()

st.title("TNM Stock Dashboard")
st.caption("Inventory operations workspace")

with st.sidebar:
    st.header("Navigation")
    page = st.radio("View", ["Overview", "Inventory explorer", "Data-source diagnostics"])
    st.divider()
    st.write("**Mode:**", "DEMO" if config.demo_mode else "LIVE READ-ONLY")
    st.write("Control-sheet writes:", "Disabled" if not config.control_writes_enabled else "Configured")

repository = InventoryRepository(config)
result = repository.read_inventory(demo_rows() if config.demo_mode else None)

if page == "Overview":
    st.subheader("Overview")
    if result.errors:
        st.error("Inventory is unavailable or incomplete. Review diagnostics before using it.")
        for error in result.errors:
            st.warning(error)
    else:
        quantities = [row.quantity for row in result.rows]
        first, second, third = st.columns(3)
        first.metric("Distinct products", len(result.rows))
        second.metric("Units on hand", f"{sum(quantities):g}")
        third.metric("Sources", len(result.sources))
        st.dataframe([row.as_dict() for row in result.rows], use_container_width=True, hide_index=True)

elif page == "Inventory explorer":
    st.subheader("Inventory explorer")
    query = st.text_input("Search article, category, shade, variant, unit, or pack size")
    filtered = repository.search(result.rows, query)
    if not filtered:
        st.info("No inventory matches the current search.")
    else:
        st.dataframe([row.as_dict() for row in filtered], use_container_width=True, hide_index=True)

else:
    st.subheader("Data-source diagnostics")
    st.write("Source freshness and validation status")
    for source in result.sources:
        st.success(f"{source}: read successfully")
    for error in result.errors:
        st.error(error)
    if config.demo_mode:
        st.info("Demo mode is active. Synthetic fixtures are isolated from live inventory.")
    if not config.control_writes_enabled:
        st.info("Operational writes are disabled until a transactional persistence layer and approved control-sheet schema exist.")
