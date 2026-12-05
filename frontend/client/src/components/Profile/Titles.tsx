import { Card } from "react-bootstrap";

export function Titles({
  firstName,
  lastName,
  department,
  jobTitle,
  email,
  employeeId,
  explanationText,
  className,
}: {
  firstName: string;
  lastName: string;
  department?: string;
  jobTitle?: string;
  email?: string;
  employeeId?: string;
  explanationText?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      {/* TODO swap names in different locale */}
      <Card.Title>
        {lastName} {firstName}
      </Card.Title>
      {employeeId && <Card.Subtitle>{employeeId}</Card.Subtitle>}
      {department && <Card.Subtitle>{department}</Card.Subtitle>}
      {jobTitle && <Card.Subtitle>{jobTitle}</Card.Subtitle>}
      {email && <Card.Subtitle>{email}</Card.Subtitle>}
      {explanationText && <Card.Subtitle>{explanationText}</Card.Subtitle>}
    </div>
  );
}
