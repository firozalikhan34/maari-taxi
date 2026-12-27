import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSiteSettings } from '../context/useSiteSettings';

type LegalPageProps = {
  title: string;
  intro: string;
  children: React.ReactNode;
  updated?: string;
};

const updated = '21 December 2026';

function LegalPage({ title, intro, children, updated: lastUpdated = updated }: LegalPageProps) {
  const settings = useSiteSettings();
  const phoneHref = `tel:${settings.phone.replace(/[^+0-9]/g, '')}`;

  useEffect(() => {
    document.title = `${title} | MaariGadi`;
    return () => { document.title = 'MaariGadi'; };
  }, [title]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="mb-6 text-xs font-semibold text-slate-500">
        <Link to="/" className="hover:text-amber-700">Home</Link> / {title}
      </div>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm">
        <header className="border-b border-slate-200 pb-6 mb-7">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">{intro}</p>
          <p className="mt-3 text-xs text-slate-500">Last updated: {lastUpdated}</p>
        </header>
        <div className="space-y-7 text-sm leading-7 text-slate-700 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-slate-950 [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_a]:text-amber-800 [&_a]:underline [&_a]:underline-offset-2">
          {children}
          <section>
            <h2>Contact us</h2>
            <p>For questions or requests about this policy, contact MaariGadi support at <a href={phoneHref}>{settings.phone}</a>. For a booking issue, please keep your booking ID and registered phone number ready.</p>
          </section>
        </div>
      </article>
      <nav aria-label="Other policies" className="flex flex-wrap gap-4 text-xs font-semibold mt-6">
        <Link to="/privacy-policy" className="text-amber-800 hover:underline">Privacy Policy</Link>
        <Link to="/terms-and-conditions" className="text-amber-800 hover:underline">Terms &amp; Conditions</Link>
        <Link to="/return-refund-policy" className="text-amber-800 hover:underline">Return &amp; Refund Policy</Link>
        <Link to="/disclaimer" className="text-amber-800 hover:underline">Disclaimer</Link>
      </nav>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return <LegalPage title="Privacy Policy" intro="This policy explains how MaariGadi handles information when you use our cab booking website, customer app, or driver portal.">
    <section>
      <h2>Information we collect</h2>
      <ul>
        <li>Customer contact and booking details, such as name, mobile number, optional email, pickup and drop locations, trip dates, passenger details, instructions, and ride history.</li>
        <li>Driver partner details needed to review an application and operate rides, including contact details, licence and vehicle information, submitted documents, availability, and location shared while an active ride is in progress.</li>
        <li>Payment method, transaction status, payment reference, fare and refund details. Online checkout is handled by Razorpay; we do not ask you to enter card or UPI credentials into our booking form.</li>
        <li>Technical information needed to run and protect the service, such as browser or device information, session data, and service logs. The website and app may keep booking or sign-in information in local storage.</li>
      </ul>
    </section>
    <section>
      <h2>How we use information</h2>
      <p>We use this information to verify your phone number, create and manage bookings, calculate fares and routes, assign drivers, process payments, provide trip updates and customer support, investigate disputes, prevent misuse, and meet applicable recordkeeping obligations. We send WhatsApp ride updates or operational messages when you opt in; verification codes are sent when you request them.</p>
    </section>
    <section>
      <h2>Who receives information</h2>
      <p>Booking details needed for a ride are shared with the assigned driver and our operations team. We use service providers for payments (Razorpay), maps and routes (Google Maps), phone verification (Firebase or WhatsApp, when enabled), and messaging. These providers handle relevant data under their own privacy terms. We may disclose information when required by law or to protect users and the service.</p>
    </section>
    <section>
      <h2>Your choices and requests</h2>
      <p>You can edit your profile details in the app. You may decline optional WhatsApp updates, withdraw an earlier opt-in, or contact support to request access, correction, or deletion of personal information. We may need to keep some booking, payment, or safety records where required for an ongoing service, dispute, or legal obligation.</p>
    </section>
    <section>
      <h2>Storage and security</h2>
      <p>We keep information for as long as needed for the purposes above and applicable legal requirements, then delete or anonymise it when appropriate. We use access controls and other reasonable safeguards, but no internet service can promise absolute security. Please do not share OTPs or passwords with anyone.</p>
    </section>
    <section>
      <h2>Changes</h2>
      <p>We may update this policy as the service changes. The latest version and its update date will be available on this page.</p>
    </section>
  </LegalPage>;
}

export function TermsAndConditionsPage() {
  return <LegalPage title="Terms & Conditions" intro="These terms apply when you use MaariGadi to book a chauffeur-driven cab in India.">
    <section>
      <h2>Bookings and eligibility</h2>
      <p>Provide accurate contact, pickup, drop, and trip details. A booking is subject to vehicle and driver availability. Driver and vehicle details appear after assignment. You are responsible for being reachable at the registered phone number and ready at the agreed pickup point.</p>
    </section>
    <section>
      <h2>Fare and payment</h2>
      <p>The booking summary shows an estimated fare in INR and the chosen payment method. Extra distance or time, parking, permits, tolls not included in the estimate, and other charges disclosed in the booking summary may be payable based on the trip and actual receipts. Cash bookings are paid to the driver after the ride. Online bookings use Razorpay and enter dispatch only after payment is confirmed.</p>
    </section>
    <section>
      <h2>Cancellations and refunds</h2>
      <p>Cash bookings can be cancelled in Booking Details before the ride starts without a cancellation fee. For an online booking, contact support to request cancellation and a refund. See the <Link to="/return-refund-policy">Return &amp; Refund Policy</Link> for eligibility and timelines.</p>
    </section>
    <section>
      <h2>Ride conduct</h2>
      <p>Customers and drivers should treat each other respectfully and follow applicable traffic and safety rules. Do not use the service for unlawful activity, carry prohibited items, or ask a driver to operate unsafely. We may refuse or stop a ride where safety or legal requirements demand it.</p>
    </section>
    <section>
      <h2>Service changes and support</h2>
      <p>Traffic, weather, road closures, vehicle issues, and other circumstances can affect pickup times or routes. If a driver or vehicle cannot be supplied, contact support so we can arrange an alternative or address any payment under our refund policy. Raise fare or service concerns with your booking ID as soon as possible.</p>
    </section>
    <section>
      <h2>Updates to these terms</h2>
      <p>We may update these terms for future use of the service. The current version and update date will be shown here. Your rights under applicable law remain available.</p>
    </section>
  </LegalPage>;
}

export function ReturnRefundPolicyPage() {
  return <LegalPage title="Return & Refund Policy" intro="Cab rides are services, so there is no physical product to return. This policy explains cancellations, payment reversals, and refund requests.">
    <section>
      <h2>Cash bookings</h2>
      <p>You can cancel a cash booking from Booking Details while it is still pending or assigned and before the ride starts. There is no cancellation fee, and no refund is due if no cash has been collected. After a ride starts, contact support for any service or fare concern.</p>
    </section>
    <section>
      <h2>Online bookings</h2>
      <p>Online bookings cannot be cancelled automatically in the app. Contact support with your booking ID and registered phone number before the ride starts. If the ride is cancelled before service begins, the captured fare is eligible for a full refund. If MaariGadi cannot provide the booked ride and no alternative is accepted, the captured fare is also eligible for a full refund. A ride already started or completed is reviewed individually for any service failure or incorrect charge; an approved refund may be full or partial.</p>
    </section>
    <section>
      <h2>How to request a refund</h2>
      <p>Call the support number below and provide your booking ID, registered phone number, and payment reference if available. We review the ride and payment status and aim to respond within 7 business days. Once a refund is approved, we aim to initiate it to the original payment method within 7 business days. The payment provider or bank may take approximately 5–7 working days after initiation to credit it. We will share the available refund reference if you need to follow up.</p>
    </section>
    <section>
      <h2>Failed or duplicate payments</h2>
      <p>If money was debited but the booking still shows payment pending, use “Check payment status” on Booking Details or contact support before paying again. We will verify any duplicate captured payment and refund the extra amount to the original payment method. A failed or uncaptured payment may be reversed by the payment provider or bank without a separate MaariGadi refund.</p>
    </section>
  </LegalPage>;
}

export function DisclaimerPage() {
  return <LegalPage title="Disclaimer" updated="22 December 2026" intro="Important information about fares, routes, ride updates, and third-party services in the Maari Gadi app.">
    <section>
      <h2>Fares and journey times</h2>
      <p>Routes, distances, travel times, and fares shown before confirmation are estimates based on the trip details and information available at that time. The booking summary explains the applicable fare and any extra charges. Check it before confirming a ride.</p>
    </section>
    <section>
      <h2>Driver availability and trip updates</h2>
      <p>A submitted booking is subject to driver and vehicle availability. Pickup times and routes can change because of traffic, weather, road closures, or other service conditions. Driver location and booking status updates may be delayed. Check Booking Details for the latest available status and contact support if you need help.</p>
    </section>
    <section>
      <h2>External services</h2>
      <p>Address search and routes, phone verification, online payments, and external links may use Google Maps, Firebase, Razorpay, WhatsApp, or your device's installed apps. These services can have their own terms and availability. If a payment appears to have failed or remains pending, check its status in Booking Details or contact support before paying again.</p>
    </section>
    <section>
      <h2>Policies and support</h2>
      <p>Please also read our <Link to="/terms-and-conditions">Terms &amp; Conditions</Link>, <Link to="/privacy-policy">Privacy Policy</Link>, and <Link to="/return-refund-policy">Return &amp; Refund Policy</Link>. This page does not limit rights available under applicable law.</p>
    </section>
  </LegalPage>;
}
