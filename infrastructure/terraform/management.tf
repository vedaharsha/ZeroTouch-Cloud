# ZeroTouch Cloud Management Role

data "aws_iam_role" "management_source" {
  name = "AccountFullAccessRole"
}

# Restricted Dashboard IAM Role

resource "aws_iam_role" "dashboard" {

  name = "ZeroTouchDashboardRole"

  description = "Restricted ZeroTouch Cloud dashboard management role"

  assume_role_policy = jsonencode({

    Version = "2012-10-17"

    Statement = [
      {
        Effect = "Allow"

        Principal = {
          AWS = data.aws_iam_role.management_source.arn
        }

        Action = "sts:AssumeRole"
      }
    ]

  })

  tags = {
    Name = "ZeroTouch-Dashboard-Role"
  }
}

# Dashboard Management Permissions

resource "aws_iam_role_policy" "dashboard" {

  name = "ZeroTouchDashboardPolicy"

  role = aws_iam_role.dashboard.id

  policy = jsonencode({

    Version = "2012-10-17"

    Statement = [

      {
        Sid = "ReadEC2Information"

        Effect = "Allow"

        Action = [
          "ec2:DescribeInstances",
          "ec2:DescribeInstanceStatus"
        ]

        Resource = "*"

        Condition = {
          StringEquals = {
            "aws:RequestedRegion" = var.aws_region
          }
        }
      },

      {
        Sid = "ManageZeroTouchInstance"

        Effect = "Allow"

        Action = [
          "ec2:StartInstances",
          "ec2:StopInstances",
          "ec2:RebootInstances"
        ]

        Resource = aws_instance.backend.arn
      },

      {
        Sid = "ReadZeroTouchContainerImages"

        Effect = "Allow"

        Action = [
          "ecr:DescribeImages",
          "ecr:ListImages",
          "ecr:DescribeRepositories"
        ]

        Resource = aws_ecr_repository.backend.arn
      }

    ]

  })
}

# Dashboard Role Output

output "dashboard_role_arn" {

  description = "ZeroTouch Cloud dashboard management role"

  value = aws_iam_role.dashboard.arn

}