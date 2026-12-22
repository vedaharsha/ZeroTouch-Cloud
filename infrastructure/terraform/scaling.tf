# ==========================================================
# ZeroTouch Cloud
# Phase 12 - Auto Scaling and Application Load Balancing
# ==========================================================

variable "enable_scaling" {
  description = "Enable temporary Auto Scaling demonstration infrastructure"
  type        = bool
  default     = false
}

variable "scaling_image_digest" {
  description = "Verified ECR image digest for scaling workers"
  type        = string
  default     = ""

  validation {
    condition = (
      var.scaling_image_digest == "" ||
      can(regex("^sha256:[a-f0-9]{64}$", var.scaling_image_digest))
    )

    error_message = "Provide a valid ECR SHA256 image digest."
  }
}

variable "scaling_min_capacity" {
  description = "Minimum number of scaling workers"
  type        = number
  default     = 1

  validation {
    condition     = contains([1, 2], var.scaling_min_capacity)
    error_message = "Minimum capacity must be 1 or 2."
  }
}

locals {
  scaling_count = var.enable_scaling ? 1 : 0
}

# 1. Second Availability Zone

resource "aws_subnet" "scaling" {
  count = local.scaling_count

  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.42.2.0/24"
  availability_zone       = "ap-southeast-2a"
  map_public_ip_on_launch = false

  lifecycle {
    precondition {
      condition     = aws_subnet.public.availability_zone != "ap-southeast-2a"
      error_message = "The scaling subnet must use a different Availability Zone."
    }
  }

  tags = {
    Name = "ZeroTouch-Scaling-Subnet"
  }
}

# 2. Route Table Association

resource "aws_route_table_association" "scaling" {
  count = local.scaling_count

  subnet_id      = aws_subnet.scaling[0].id
  route_table_id = aws_route_table.public.id
}

# 3. Load Balancer Security Group

resource "aws_security_group" "scaling_alb" {
  count = local.scaling_count

  name_prefix = "zerotouch-alb-"
  description = "Internal ZeroTouch application load balancer"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "ZeroTouch-ALB-Security-Group"
  }
}

# 4. Scaling Worker Security Group

resource "aws_security_group" "scaling_worker" {
  count = local.scaling_count

  name_prefix = "zerotouch-worker-"
  description = "ZeroTouch Auto Scaling workers"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "ZeroTouch-Worker-Security-Group"
  }
}

# 5. Existing Server to Internal ALB

resource "aws_vpc_security_group_egress_rule" "backend_to_alb" {
  count = local.scaling_count

  security_group_id            = aws_security_group.backend.id
  referenced_security_group_id = aws_security_group.scaling_alb[0].id

  ip_protocol = "tcp"
  from_port   = 80
  to_port     = 80

  description = "Allow internal load balancer testing"
}

resource "aws_vpc_security_group_ingress_rule" "scaling_alb_http" {
  count = local.scaling_count

  security_group_id            = aws_security_group.scaling_alb[0].id
  referenced_security_group_id = aws_security_group.backend.id

  ip_protocol = "tcp"
  from_port   = 80
  to_port     = 80

  description = "Allow HTTP from ZeroTouch backend security group"
}

# 6. Load Balancer to Workers

resource "aws_vpc_security_group_egress_rule" "alb_to_worker" {
  count = local.scaling_count

  security_group_id            = aws_security_group.scaling_alb[0].id
  referenced_security_group_id = aws_security_group.scaling_worker[0].id

  ip_protocol = "tcp"
  from_port   = 8000
  to_port     = 8000

  description = "Forward application traffic to workers"
}

resource "aws_vpc_security_group_ingress_rule" "worker_application" {
  count = local.scaling_count

  security_group_id            = aws_security_group.scaling_worker[0].id
  referenced_security_group_id = aws_security_group.scaling_alb[0].id

  ip_protocol = "tcp"
  from_port   = 8000
  to_port     = 8000

  description = "Allow application traffic only from ALB"
}

# 7. Worker HTTPS Access

resource "aws_vpc_security_group_egress_rule" "worker_https" {
  count = local.scaling_count

  security_group_id = aws_security_group.scaling_worker[0].id

  ip_protocol = "tcp"
  from_port   = 443
  to_port     = 443
  cidr_ipv4   = "0.0.0.0/0"

  description = "HTTPS access for AWS services and package installation"
}

# 8. Internal Application Load Balancer

resource "aws_lb" "scaling" {
  count = local.scaling_count

  name               = "zerotouch-demo-alb"
  internal           = true
  load_balancer_type = "application"

  security_groups = [
    aws_security_group.scaling_alb[0].id
  ]

  subnets = [
    aws_subnet.public.id,
    aws_subnet.scaling[0].id
  ]

  enable_deletion_protection = false
  drop_invalid_header_fields = true

  tags = {
    Name = "ZeroTouch-Application-Load-Balancer"
  }
}

# 9. Target Group

resource "aws_lb_target_group" "scaling" {
  count = local.scaling_count

  name        = "zerotouch-demo-targets"
  port        = 8000
  protocol    = "HTTP"
  target_type = "instance"
  vpc_id      = aws_vpc.main.id

  deregistration_delay = 30

  health_check {
    enabled             = true
    path                = "/health"
    protocol            = "HTTP"
    port                = "traffic-port"
    matcher             = "200"
    interval            = 30
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }

  tags = {
    Name = "ZeroTouch-Target-Group"
  }
}

# 10. HTTP Listener

resource "aws_lb_listener" "scaling" {
  count = local.scaling_count

  load_balancer_arn = aws_lb.scaling[0].arn

  port     = 80
  protocol = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.scaling[0].arn
  }
}

# 11. EC2 Launch Template

resource "aws_launch_template" "scaling" {
  count = local.scaling_count

  name_prefix   = "zerotouch-worker-"
  image_id      = data.aws_ssm_parameter.ami.value
  instance_type = var.instance_type

  iam_instance_profile {
    name = aws_iam_instance_profile.backend.name
  }

  network_interfaces {
    associate_public_ip_address = true

    security_groups = [
      aws_security_group.scaling_worker[0].id
    ]

    delete_on_termination = true
  }

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  block_device_mappings {
    device_name = "/dev/xvda"

    ebs {
      encrypted             = true
      volume_type           = "gp3"
      volume_size           = 10
      delete_on_termination = true
    }
  }

  tag_specifications {
    resource_type = "instance"

    tags = {
      Name        = "ZeroTouch-Scaling-Worker"
      Project     = "ZeroTouch-Cloud"
      Environment = "Development"
      ManagedBy   = "Terraform"
    }
  }

  tag_specifications {
    resource_type = "volume"

    tags = {
      Name        = "ZeroTouch-Scaling-Volume"
      Project     = "ZeroTouch-Cloud"
      Environment = "Development"
    }
  }

  user_data = base64encode(replace(<<-EOF
    #!/bin/bash
    set -euo pipefail

    exec > >(tee -a /var/log/zerotouch-bootstrap.log) 2>&1

    echo "Starting ZeroTouch worker configuration"

    systemctl enable --now amazon-ssm-agent

    dnf install -y docker

    systemctl enable --now docker

    REGION="${var.aws_region}"
    REPOSITORY="${aws_ecr_repository.backend.repository_url}"
    DIGEST="${var.scaling_image_digest}"

    REGISTRY=$(echo "$REPOSITORY" | cut -d/ -f1)

    IMAGE="$REPOSITORY@$DIGEST"

    export DOCKER_CONFIG=$(mktemp -d)

    trap 'rm -rf "$DOCKER_CONFIG"' EXIT

    for attempt in $(seq 1 6)
    do
      if aws ecr get-login-password --region "$REGION" |
        docker login --username AWS --password-stdin "$REGISTRY" &&
        docker pull "$IMAGE"
      then
        break
      fi

      sleep 10
    done

    docker image inspect "$IMAGE" >/dev/null

    docker run -d \
      --name zerotouch-backend \
      --restart unless-stopped \
      --log-opt max-size=10m \
      --log-opt max-file=3 \
      -p 8000:8000 \
      "$IMAGE"

    for attempt in $(seq 1 30)
    do
      if curl -fsS --max-time 5 http://127.0.0.1:8000/health
      then
        echo "ZeroTouch worker healthy"
        exit 0
      fi

      sleep 5
    done

    echo "ZeroTouch worker health check failed"

    exit 1
  EOF
  , "\r", ""))

  lifecycle {
    precondition {
      condition     = var.scaling_image_digest != ""
      error_message = "A verified ECR image digest is required."
    }
  }

  tags = {
    Name = "ZeroTouch-Launch-Template"
  }
}

# 12. Auto Scaling Group

resource "aws_autoscaling_group" "scaling" {
  count = local.scaling_count

  name = "zerotouch-demo-asg"

  min_size         = var.scaling_min_capacity
  max_size         = 2
  desired_capacity = var.scaling_min_capacity

  health_check_type         = "ELB"
  health_check_grace_period = 420

  default_instance_warmup = 300

  min_elb_capacity          = var.scaling_min_capacity
  wait_for_capacity_timeout = "15m"

  vpc_zone_identifier = [
    aws_subnet.public.id,
    aws_subnet.scaling[0].id
  ]

  target_group_arns = [
    aws_lb_target_group.scaling[0].arn
  ]

  launch_template {
    id      = aws_launch_template.scaling[0].id
    version = aws_launch_template.scaling[0].latest_version
  }

  tag {
    key                 = "Name"
    value               = "ZeroTouch-Scaling-Worker"
    propagate_at_launch = true
  }

  enabled_metrics = [
    "GroupDesiredCapacity",
    "GroupInServiceInstances",
    "GroupTotalInstances"
  ]

  lifecycle {
    ignore_changes = [
      desired_capacity
    ]
  }

  depends_on = [
    aws_lb_listener.scaling,
    aws_route_table_association.scaling,
    aws_vpc_security_group_egress_rule.worker_https,
    aws_vpc_security_group_ingress_rule.worker_application,
    aws_vpc_security_group_egress_rule.alb_to_worker,
    aws_iam_role_policy.pull,
    aws_iam_role_policy_attachment.ssm
  ]
}

# 13. CPU-Based Dynamic Scaling

resource "aws_autoscaling_policy" "scaling_cpu" {
  count = local.scaling_count

  name                   = "ZeroTouch-CPU-Target-Tracking"
  autoscaling_group_name = aws_autoscaling_group.scaling[0].name
  policy_type            = "TargetTrackingScaling"

  target_tracking_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ASGAverageCPUUtilization"
    }

    target_value = 50
  }
}

# 14. Scaling Outputs

output "scaling_enabled" {
  description = "Auto Scaling environment status"
  value       = var.enable_scaling
}

output "scaling_alb_dns" {
  description = "Internal application load balancer DNS name"
  value       = try(aws_lb.scaling[0].dns_name, null)
}

output "scaling_asg_name" {
  description = "Auto Scaling Group name"
  value       = try(aws_autoscaling_group.scaling[0].name, null)
}

output "scaling_target_group_arn" {
  description = "Application target group ARN"
  value       = try(aws_lb_target_group.scaling[0].arn, null)
}
