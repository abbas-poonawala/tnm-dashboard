from __future__ import annotations

import streamlit as st
from werkzeug.security import check_password_hash

from .config import Settings


def authenticate(config: Settings) -> bool:
    if not config.auth_password_hash:
        st.warning("Authentication is not configured. Set TNM_AUTH_PASSWORD_HASH before using live data.")
        return config.demo_mode
    if st.session_state.get("authenticated"):
        return True
    with st.form("login"):
        password = st.text_input("Password", type="password")
        submitted = st.form_submit_button("Sign in")
    if submitted:
        if check_password_hash(config.auth_password_hash, password):
            st.session_state["authenticated"] = True
            st.rerun()
        st.error("Invalid credentials.")
    return False
