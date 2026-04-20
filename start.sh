#!/bin/bash
conda activate slam
export TIANDITU_API_KEY="041a9ed5a8ab02e67ef6f0527f0ba3b1"
cd /home/swellow/codeproject/slam
/home/swellow/miniconda3/envs/slam/bin/uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
