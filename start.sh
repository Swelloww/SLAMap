#!/bin/bash
export TIANDITU_API_KEY="API key"
cd /home/swellow/codeproject/slam
/home/swellow/miniconda3/envs/slam/bin/uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
