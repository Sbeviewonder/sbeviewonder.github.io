param(
    [string]$Base = 'http://127.0.0.1:5000'
)

$api = "$Base/api/courses"
$fixture = @{
    name = 'Practical AI Workflows'
    description = 'Temporary portfolio demo course'
    target_date = '2027-01-31'
    status = 'Not Started'
}
$created = Invoke-RestMethod -Uri $api -Method Post -ContentType 'application/json' -Body ($fixture | ConvertTo-Json)
$id = $created.course.id
if (-not $id) { throw 'The create request did not return a course ID.' }
try {
    $course = "$api/$id"
    Invoke-RestMethod -Uri $course -Method Put -ContentType 'application/json' -Body '{"status":"In Progress"}' | Out-Null
    $updated = Invoke-RestMethod -Uri $course
    if ($updated.course.status -ne 'In Progress') { throw 'Course status did not persist.' }
    $updated.course
}
finally {
    Invoke-RestMethod -Uri "$api/$id" -Method Delete | Out-Null
}

