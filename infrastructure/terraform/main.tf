locals {
  name = "zerotouch-cloud-demo"
}

# Amazon Linux 2023
data "aws_ssm_parameter" "ami" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

# 1. Virtual Private Cloud
resource "aws_vpc" "main" {
  cidr_block           = "10.42.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name = "ZeroTouch-VPC"
  }
}

# 2. Public Subnet
resource "aws_subnet" "public" {
  vpc_id     = aws_vpc.main.id
  cidr_block = "10.42.1.0/24"

  tags = {
    Name = "ZeroTouch-Public-Subnet"
  }
}

# 3. Internet Gateway
resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "ZeroTouch-IGW"
  }
}

# 4. Route Table
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = {
    Name = "ZeroTouch-Route-Table"
  }
}

# 5. Route Table Association
resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# 6. Security Group
resource "aws_security_group" "backend" {
  name_prefix = "zerotouch-"
  description = "ZeroTouch Cloud Security Group"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "ZeroTouch-Security-Group"
  }
}

# 7. Outbound HTTPS Connectivity
resource "aws_vpc_security_group_egress_rule" "https" {
  security_group_id = aws_security_group.backend.id
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = "0.0.0.0/0"
}

# 8. Elastic Container Registry
resource "aws_ecr_repository" "backend" {
  name                 = local.name
  image_tag_mutability = "IMMUTABLE"
  force_delete         = false

  image_scanning_configuration {
    scan_on_push = true
  }
}

# 9. IAM Role
resource "aws_iam_role" "backend" {
  name_prefix = "zerotouch-demo-"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = {
        Service = "ec2.amazonaws.com"
      }
      Action = "sts:AssumeRole"
    }]
  })
}

# 10. Systems Manager Access
resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.backend.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

# 11. ECR Image Pull Permissions
resource "aws_iam_role_policy" "pull" {
  role = aws_iam_role.backend.id
  name = "ZeroTouchECRPull"

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = "ecr:GetAuthorizationToken"
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:GetDownloadUrlForLayer",
          "ecr:BatchGetImage"
        ]
        Resource = aws_ecr_repository.backend.arn
      }
    ]
  })
}

# 12. IAM Instance Profile
resource "aws_iam_instance_profile" "backend" {
  name_prefix = "zerotouch-demo-"
  role        = aws_iam_role.backend.name
}

# 13. EC2 Instance
resource "aws_instance" "backend" {
  ami                         = data.aws_ssm_parameter.ami.value
  instance_type               = var.instance_type
  subnet_id                   = aws_subnet.public.id
  associate_public_ip_address = true

  vpc_security_group_ids = [
    aws_security_group.backend.id
  ]

  iam_instance_profile = aws_iam_instance_profile.backend.name

  metadata_options {
    http_tokens = "required"
  }

  root_block_device {
    encrypted             = true
    volume_type           = "gp3"
    volume_size           = 10
    delete_on_termination = true
  }

  user_data_replace_on_change = true

  user_data = <<-EOF
    #!/bin/bash
    set -eu
    systemctl enable --now amazon-ssm-agent
    dnf install -y docker
    systemctl enable --now docker
  EOF

  depends_on = [
    aws_route_table_association.public,
    aws_vpc_security_group_egress_rule.https,
    aws_iam_role_policy_attachment.ssm,
    aws_iam_role_policy.pull
  ]

  tags = {
    Name = "ZeroTouch-Cloud-Server"
  }
}
