# ==========================================================
# ZeroTouch Cloud
# Application Failure Monitoring
# ==========================================================

resource "aws_cloudwatch_log_metric_filter" "application_errors" {
  name           = "ZeroTouch-HTTP-5xx-Filter"
  log_group_name = aws_cloudwatch_log_group.backend.name

  pattern = "%HTTP/1\\.[01]\\x22\\s5[0-9][0-9]\\s%"

  metric_transformation {
    name          = "Application5xxErrors"
    namespace     = "ZeroTouchCloud/Application"
    value         = "1"
    default_value = 0
    unit          = "Count"
  }
}

resource "aws_cloudwatch_metric_alarm" "application_errors" {
  alarm_name = "ZeroTouch-Application-5xx-Errors"

  alarm_description = "Three or more HTTP server errors within five minutes"

  namespace   = "ZeroTouchCloud/Application"
  metric_name = "Application5xxErrors"

  comparison_operator = "GreaterThanOrEqualToThreshold"

  threshold           = 3
  evaluation_periods  = 1
  datapoints_to_alarm = 1
  period              = 300
  statistic           = "Sum"
  unit                = "Count"

  treat_missing_data = "notBreaching"

  alarm_actions = [
    aws_sns_topic.alerts.arn
  ]

  ok_actions = [
    aws_sns_topic.alerts.arn
  ]

  depends_on = [
    aws_cloudwatch_log_metric_filter.application_errors
  ]

  tags = {
    Name = "ZeroTouch-Application-Error-Alarm"
  }
}

output "application_error_alarm" {
  description = "Application HTTP 5xx monitoring alarm"
  value       = aws_cloudwatch_metric_alarm.application_errors.alarm_name
}
