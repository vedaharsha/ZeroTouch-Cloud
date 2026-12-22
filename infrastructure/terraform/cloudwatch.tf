# ==========================================================
# ZeroTouch Cloud
# Phase 13 - CloudWatch Monitoring and SNS Notifications
# ==========================================================

# 1. Centralized Application Log Group

resource "aws_cloudwatch_log_group" "backend" {
  name              = "/zerotouch-cloud/backend"
  retention_in_days = 7

  tags = {
    Name = "ZeroTouch-Backend-Logs"
  }
}

# 2. Restricted CloudWatch Logging Permissions

resource "aws_iam_role_policy" "cloudwatch_logs" {
  name = "ZeroTouchCloudWatchLogging"
  role = aws_iam_role.backend.id

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Sid    = "WriteZeroTouchApplicationLogs"
        Effect = "Allow"

        Action = [
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]

        Resource = "${aws_cloudwatch_log_group.backend.arn}:log-stream:*"
      }
    ]
  })
}

# 3. SNS Notification Topic

resource "aws_sns_topic" "alerts" {
  name         = "zerotouch-cloud-alerts"
  display_name = "ZeroTouch Cloud Alerts"

  tags = {
    Name = "ZeroTouch-Alert-Topic"
  }
}

# 4. High CPU Utilization Alarm

resource "aws_cloudwatch_metric_alarm" "high_cpu" {
  alarm_name        = "ZeroTouch-High-CPU"
  alarm_description = "EC2 CPU utilization exceeds 70 percent"

  namespace   = "AWS/EC2"
  metric_name = "CPUUtilization"

  comparison_operator = "GreaterThanThreshold"

  threshold           = 70
  evaluation_periods  = 2
  datapoints_to_alarm = 2
  period              = 300
  statistic           = "Average"

  treat_missing_data = "missing"

  dimensions = {
    InstanceId = aws_instance.backend.id
  }

  alarm_actions = [
    aws_sns_topic.alerts.arn
  ]

  ok_actions = [
    aws_sns_topic.alerts.arn
  ]

  tags = {
    Name = "ZeroTouch-CPU-Alarm"
  }
}

# 5. EC2 Status Check Failure Alarm

resource "aws_cloudwatch_metric_alarm" "instance_health" {
  alarm_name        = "ZeroTouch-Instance-Health-Failure"
  alarm_description = "EC2 instance or system status check failure"

  namespace   = "AWS/EC2"
  metric_name = "StatusCheckFailed"

  comparison_operator = "GreaterThanOrEqualToThreshold"

  threshold           = 1
  evaluation_periods  = 2
  datapoints_to_alarm = 2
  period              = 60
  statistic           = "Maximum"

  treat_missing_data = "missing"

  dimensions = {
    InstanceId = aws_instance.backend.id
  }

  alarm_actions = [
    aws_sns_topic.alerts.arn
  ]

  ok_actions = [
    aws_sns_topic.alerts.arn
  ]

  tags = {
    Name = "ZeroTouch-Health-Alarm"
  }
}

# 6. Monitoring Outputs

output "cloudwatch_log_group" {
  description = "ZeroTouch application log group"
  value       = aws_cloudwatch_log_group.backend.name
}

output "sns_alert_topic_arn" {
  description = "ZeroTouch notification topic ARN"
  value       = aws_sns_topic.alerts.arn
}

output "cpu_alarm_name" {
  description = "High CPU utilization alarm"
  value       = aws_cloudwatch_metric_alarm.high_cpu.alarm_name
}

output "instance_health_alarm_name" {
  description = "EC2 health monitoring alarm"
  value       = aws_cloudwatch_metric_alarm.instance_health.alarm_name
}
