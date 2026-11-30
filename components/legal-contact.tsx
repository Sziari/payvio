import { legal } from "@/config/legal";

/** Contact line used by both pages. */
export function Contact() {
  return (
    <p>
      {legal.companyLegalName}
      {legal.mailingAddress && <>, {legal.mailingAddress}</>}
      {legal.contactEmail ? (
        <>
          . Email:{" "}
          <a className="underline" href={`mailto:${legal.contactEmail}`}>
            {legal.contactEmail}
          </a>
        </>
      ) : (
        "."
      )}
    </p>
  );
}
