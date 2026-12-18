/** "Step 1 of 4" under an onboarding title. */
export function StepLabel({ step, of }: { step: number; of: number }) {
  return (
    <p className="-mt-1 pb-4 text-[13px] leading-[18px] text-secondary">
      Step {step} of {of}
    </p>
  );
}
