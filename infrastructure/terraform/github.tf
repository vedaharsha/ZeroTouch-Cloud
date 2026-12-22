resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_iam_role" "release" {
  name = "ZeroTouchGitHubDeploy"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [{
      Effect = "Allow"

      Principal = {
        Federated = aws_iam_openid_connect_provider.github.arn
      }

      Action = "sts:AssumeRoleWithWebIdentity"

      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = "repo:vedaharsha@193670731/ZeroTouch-Cloud@1505918522:environment:production"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "release" {
  role = aws_iam_role.release.id
  name = "ZeroTouchPublishAndDeploy"

  policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Effect = "Allow"

        Action = [
          "ecr:GetAuthorizationToken",
          "ssm:GetCommandInvocation"
        ]

        Resource = "*"
      },
      {
        Effect = "Allow"

        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:InitiateLayerUpload",
          "ecr:UploadLayerPart",
          "ecr:CompleteLayerUpload",
          "ecr:PutImage",
          "ecr:BatchGetImage"
        ]

        Resource = aws_ecr_repository.backend.arn
      },
      {
        Effect = "Allow"

        Action = "ssm:SendCommand"

        Resource = [
          aws_ssm_document.release.arn,
          aws_instance.backend.arn
        ]
      }
    ]
  })
}

resource "aws_ssm_document" "release" {
  name            = "ZeroTouchDeploy"
  document_type   = "Command"
  document_format = "JSON"

  content = jsonencode({
    schemaVersion = "2.2"

    description = "Deploy a tested immutable image and restore the last container on failure"

    parameters = {
      Tag = {
        type           = "String"
        allowedPattern = "^[a-f0-9]{40}-[0-9]+-[0-9]+$"
      }
    }

    mainSteps = [{
      action = "aws:runShellScript"
      name   = "deploy"

      inputs = {
        timeoutSeconds = "300"

        runCommand = [replace(<<-SH
          set -eu

          exec 9>/run/zerotouch.lock
          flock -n 9 || exit 1

          repo='${aws_ecr_repository.backend.repository_url}'
          registry=$(echo "$repo" | cut -d/ -f1)
          image="$repo:{{ Tag }}"

          export DOCKER_CONFIG=$(mktemp -d)
          trap 'rm -rf "$DOCKER_CONFIG"' EXIT

          aws ecr get-login-password --region ${var.aws_region} | docker login --username AWS --password-stdin "$registry"

          docker pull "$image"

          app=zerotouch-backend
          old=zerotouch-previous

          healthy() {
            for n in $(seq 1 20); do
              if curl -fsS --max-time 2 http://127.0.0.1:8000/health; then
                return 0
              fi
              sleep 2
            done

            return 1
          }

          if docker inspect "$app" >/dev/null 2>&1; then
            docker rm -f "$old" >/dev/null 2>&1 || true
            docker rename "$app" "$old"
            docker stop "$old"
          fi

          if docker run -d --restart unless-stopped --name "$app" --log-driver=awslogs --log-opt awslogs-region=${var.aws_region} --log-opt awslogs-group=${aws_cloudwatch_log_group.backend.name} --log-opt awslogs-create-group=false --log-opt mode=non-blocking --log-opt max-buffer-size=4m -p 127.0.0.1:8000:8000 "$image" && healthy; then
            echo "Deployment healthy"
            exit 0
          fi

          docker logs --tail 25 "$app" || true
          docker rm -f "$app" || true

          if docker inspect "$old" >/dev/null 2>&1; then
            docker rename "$old" "$app"
            docker start "$app"

            healthy || {
              echo "Rollback unhealthy"
              exit 1
            }

            echo "Previous version restored"
          else
            echo "No previous version available"
          fi

          exit 1
        SH
        , "\r", "")]
      }
    }]
  })
}

output "deploy_role_arn" {
  value = aws_iam_role.release.arn
}