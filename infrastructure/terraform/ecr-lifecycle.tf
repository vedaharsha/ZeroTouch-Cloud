# ZeroTouch Cloud
# Amazon ECR Storage Optimization

resource "aws_ecr_lifecycle_policy" "backend" {
  repository = aws_ecr_repository.backend.name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Retain latest 10 tagged deployments"

        selection = {
          tagStatus      = "tagged"
          tagPatternList = ["*-*-*"]
          countType      = "imageCountMoreThan"
          countNumber    = 10
        }

        action = {
          type = "expire"
        }
      },
      {
        rulePriority = 2
        description  = "Expire unreferenced untagged images after 7 days"

        selection = {
          tagStatus   = "untagged"
          countType   = "sinceImagePushed"
          countUnit   = "days"
          countNumber = 7
        }

        action = {
          type = "expire"
        }
      }
    ]
  })
}

output "ecr_lifecycle_repository" {
  description = "ECR repository managed by lifecycle automation"
  value       = aws_ecr_lifecycle_policy.backend.repository
}
