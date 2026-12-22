$ErrorActionPreference = "Stop"

$root = Split-Path $PSScriptRoot -Parent
$instance = "i-0f012701759b57673"
$region = "ap-southeast-2"
$profile = "zerotouch"

$inventoryPath = Join-Path $root "infrastructure\ansible\inventory.ini"
$playbookPath = Join-Path $root "infrastructure\ansible\configure.yml"

if (!(Test-Path $inventoryPath) -or !(Test-Path $playbookPath)) {
    throw "Ansible project files missing."
}

$account = aws sts get-caller-identity `
    --profile $profile `
    --query Account `
    --output text

if ($LASTEXITCODE -ne 0 -or $account -ne "950219439886") {
    throw "AWS account verification failed."
}

$inventory64 = [Convert]::ToBase64String(
    [System.IO.File]::ReadAllBytes($inventoryPath)
)

$playbook64 = [Convert]::ToBase64String(
    [System.IO.File]::ReadAllBytes($playbookPath)
)

$commands = @(
    'set -eu',
    '. /etc/os-release',
    'test "$ID" = "amzn"',
    'test "$VERSION_ID" = "2023"',
    'rpm -q ansible-core || dnf install -y ansible-core',
    'umask 077',
    'WORKDIR=$(mktemp -d /var/tmp/zerotouch-ansible.XXXXXX)',
    'trap ''rm -rf "$WORKDIR"'' EXIT',
    'cd "$WORKDIR"',
    "echo '$inventory64' | base64 -d > inventory.ini",
    "echo '$playbook64' | base64 -d > configure.yml",
    'export ANSIBLE_NOCOLOR=1',
    'export ANSIBLE_FORKS=1',
    'ansible-playbook -i inventory.ini configure.yml --syntax-check',
    'echo "FIRST EXECUTION"',
    'ansible-playbook -i inventory.ini configure.yml',
    'echo "SECOND EXECUTION"',
    'ansible-playbook -i inventory.ini configure.yml > second.log 2>&1 || { cat second.log; exit 1; }',
    'cat second.log',
    'grep -Eq "^localhost[[:space:]]*:[[:space:]]*ok=[1-9][0-9]*[[:space:]]+changed=0[[:space:]]+unreachable=0[[:space:]]+failed=0([[:space:]]|$)" second.log',
    'echo "IDEMPOTENCY TEST PASSED"',
    'curl -fsS --max-time 10 http://127.0.0.1:8000/health',
    'echo',
    'echo "ZEROTOUCH CONFIGURATION SUCCESSFUL"'
)

$parameters = @{
    commands = $commands
    executionTimeout = @("900")
}

$tempFile = [System.IO.Path]::GetTempFileName()

try {
    [System.IO.File]::WriteAllText(
        $tempFile,
        ($parameters | ConvertTo-Json -Depth 5),
        (New-Object System.Text.UTF8Encoding($false))
    )

    $commandId = aws ssm send-command `
        --instance-ids $instance `
        --document-name "AWS-RunShellScript" `
        --parameters "file://$tempFile" `
        --comment "ZeroTouch Ansible configuration and idempotency test" `
        --region $region `
        --profile $profile `
        --query "Command.CommandId" `
        --output text

    if ($LASTEXITCODE -ne 0 -or !$commandId) {
        throw "SSM submission failed."
    }

    Write-Host "Command ID: $commandId" -ForegroundColor Cyan

    $deadline = (Get-Date).AddMinutes(16)
    $completed = $false

    do {
        Start-Sleep -Seconds 5

        $raw = aws ssm list-command-invocations `
            --command-id $commandId `
            --instance-id $instance `
            --region $region `
            --profile $profile `
            --query "CommandInvocations[0].Status" `
            --output text

        if ($LASTEXITCODE -ne 0) {
            throw "Unable to retrieve SSM status."
        }

        Write-Host "Status: $raw" -ForegroundColor Yellow

        if ($raw -in @("Success","Failed","Cancelled","TimedOut")) {
            $completed = $true
            break
        }

    } while ((Get-Date) -lt $deadline)

    if (!$completed) {
        throw "Waiting period expired. Check the SSM command."
    }

    $result = aws ssm get-command-invocation `
        --command-id $commandId `
        --instance-id $instance `
        --region $region `
        --profile $profile `
        --output json |
        ConvertFrom-Json

    if ($LASTEXITCODE -ne 0) {
        throw "Unable to retrieve execution output."
    }

    Write-Host $result.StandardOutputContent

    if ($result.StandardErrorContent) {
        Write-Host $result.StandardErrorContent -ForegroundColor Yellow
    }

    if ($result.Status -ne "Success" -or
        $result.StandardOutputContent -notmatch "IDEMPOTENCY TEST PASSED") {
        throw "Ansible verification failed."
    }

    Write-Host "CONFIGURATION SUCCESSFUL" -ForegroundColor Green
    Write-Host "IDEMPOTENCY VERIFIED" -ForegroundColor Green

} finally {
    Remove-Item $tempFile -ErrorAction SilentlyContinue
}