import { AlertCircle } from "lucide-react";

export function PrayerTimesUnavailable() {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
      <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <p>
        Prayer times for this date aren&apos;t available yet. Please check{" "}
        <a
          href="https://www.e-solat.gov.my/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium underline"
        >
          JAKIM e-Solat
        </a>{" "}
        (Hulu Langat) in the meantime.
      </p>
    </div>
  );
}
