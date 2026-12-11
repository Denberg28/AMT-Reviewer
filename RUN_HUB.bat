@echo off
title AMT Reviewer - Master Database & Sync Hub
cd /d "%~dp0"
echo Starting AMT Reviewer Master Database & Sync Hub (Streamlit)...
python -m pip install -q -r hub\requirements.txt
python -m streamlit run hub\app.py
pause
