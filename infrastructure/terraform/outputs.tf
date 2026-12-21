output "instance_id" {
  description = "EC2 Instance ID"
  value       = aws_instance.backend.id
}

output "public_ip" {
  description = "EC2 Public IP Address"
  value       = aws_instance.backend.public_ip
}

output "vpc_id" {
  description = "Virtual Private Cloud ID"
  value       = aws_vpc.main.id
}

output "subnet_id" {
  description = "Public Subnet ID"
  value       = aws_subnet.public.id
}

output "repository_url" {
  description = "Docker Container Registry URL"
  value       = aws_ecr_repository.backend.repository_url
}

output "security_group_id" {
  description = "Security Group ID"
  value       = aws_security_group.backend.id
}
