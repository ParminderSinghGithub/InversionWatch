"""EventBridge-scheduled Lambda handler for InversionWatch data ingestion."""

import os

from shared.pipeline import run_ingestion


def lambda_handler(event, context):
    return run_ingestion(
        firms_map_key=os.environ.get("FIRMS_MAP_KEY", ""),
        bucket_name=os.environ["BUCKET_NAME"],
        table_name=os.environ["TABLE_NAME"],
        sns_topic_arn=os.environ.get("SNS_TOPIC_ARN", ""),
    )
