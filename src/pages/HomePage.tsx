import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  Car, 
  MapPin, 
  Plane, 
  Compass, 
  ArrowRight, 
  ArrowUpDown,
  ShieldCheck, 
  Clock, 
  Award, 
  PhoneCall, 
  MessageSquare, 
  ChevronRight, 
  ChevronDown,
  Calendar,
  Sparkles,
  CheckCircle2,
  Users,
  Briefcase,
  Star,
  Quote
} from 'lucide-react';
import { useBooking } from '../context/BookingContext';

const FAQS = [
  { q: 'How is my fare calculated?', a: 'The estimate uses your route, trip type, selected vehicle, and the fare rules configured by the operations team.' },
  { q: 'When will I receive driver details?', a: 'Driver details appear in your booking after the operations team assigns a driver.' },
  { q: 'Can I cancel a booking?', a: 'You can request cancellation from the booking details page while the booking is active.' },
];
import { RideCategory, TripType } from '../types';
import { CityAutocomplete } from '../components/booking/CityAutocomplete';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { draft, updateDraft, bookings, cities, vehicleTypes } = useBooking();

  const [activeCategory, setActiveCategory] = useState<RideCategory>(draft.category || 'outstation');
  const [activeTripType, setActiveTripType] = useState<TripType>(draft.tripType || 'one-way');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [scrollY, setScrollY] = useState(0);
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setScrollY(window.scrollY);
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setMouseOffset({ x: Math.round(x * 12), y: Math.round(y * 8) });
  };

  const handleHeroMouseLeave = () => {
    setMouseOffset({ x: 0, y: 0 });
  };

  // Quick popular city chips driven dynamically from backend cities
  const quickCities = cities.slice(0, 7).map((c) => c.name);

  const handleCategoryChange = (category: RideCategory) => {
    setActiveCategory(category);
    let defaultTrip: TripType = 'one-way';
    if (category === 'local') defaultTrip = 'local-8hr-80km';
    if (category === 'airport') defaultTrip = 'to-airport';
    setActiveTripType(defaultTrip);
    updateDraft({ category, tripType: defaultTrip });
  };

  const handleTripTypeChange = (type: TripType) => {
    setActiveTripType(type);
    updateDraft({ tripType: type });
  };

  const handleSwapCities = () => {
    if (activeCategory === 'local') return;
    const tempPickup = draft.pickupCity;
    const tempDest = draft.destinationCity;
    updateDraft({
      pickupCity: tempDest,
      destinationCity: tempPickup,
    });
  };

  const handleSearchCabs = (e: React.FormEvent) => {
    e.preventDefault();
    updateDraft({
      category: activeCategory,
      tripType: activeTripType,
    });
    // Go to Journey Details step so user can enter exact Pickup & Drop addresses for Distance API fare calculation
    navigate('/book?step=3');
  };

  const handleSelectFleetCar = (vehId: string) => {
    updateDraft({ selectedVehicleId: vehId });
    navigate('/book');
  };

  const recentActiveBookings = bookings.slice(0, 2);

  return (
    <div className="w-full max-w-full overflow-hidden pb-16">
      {/* Full-Bleed Hero Section with Dynamic Background Taxi Banner - ZERO White Margins */}
      <section
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={handleHeroMouseLeave}
        className="relative w-full bg-slate-950 text-white pt-8 sm:pt-14 pb-12 sm:pb-16 px-4 sm:px-6 md:px-8 overflow-hidden shadow-2xl border-b border-slate-800"
      >
        {/* Full-Section Background Taxi Service Banner Image with Dynamic Parallax & Measured Scrim */}
        <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
          <div
            className="w-full h-full parallax-banner"
            style={{
              transform: `translate3d(${mouseOffset.x}px, ${Math.min(scrollY * 0.16, 45) + mouseOffset.y}px, 0) scale(1.08)`,
            }}
          >
            <img
              src="/src/assets/images/hero_taxi_banner_1793904711839.jpg"
              alt="MaariGadi Cabs on Indian Expressway"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-60 filter saturate-[1.25] brightness-95"
            />
          </div>
          {/* Gradients ensuring 100% WCAG AA contrast while showcasing full background banner */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-slate-950/50" />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-transparent" />
          <div className="absolute inset-0 bg-radial-[at_top_right] from-amber-500/15 via-transparent to-transparent" />
        </div>

        <div className="relative z-10 max-w-4xl mx-auto space-y-5">
          {/* Trust Kicker */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/90 border border-slate-700 text-amber-400 text-[11px] sm:text-xs font-semibold backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Savaari-Grade Chauffeur Service · Zero Surge Pricing</span>
            </span>
          </div>

          {/* Headline */}
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight font-display text-white leading-tight drop-shadow-md">
              India&apos;s Trusted Outstation &amp; Airport Taxi Rentals
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-2xl drop-shadow-xs">
              Compare available vehicle categories, review estimated fares, and submit a booking request online.
            </p>
          </div>

          {/* Interactive Booking Box (Dark Glassmorphic Card - NO WHITE BACKGROUND) */}
          <div className="bg-slate-950/85 backdrop-blur-xl text-white rounded-2xl p-4 sm:p-6 shadow-2xl border border-slate-700/80 space-y-4">
            {/* Category Segmented Tabs */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900/90 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => handleCategoryChange('outstation')}
                className={`py-2 px-1 sm:px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer ${
                  activeCategory === 'outstation'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Compass className={`w-3.5 h-3.5 shrink-0 ${activeCategory === 'outstation' ? 'text-slate-950' : 'text-amber-400'}`} />
                <span className="truncate">Outstation</span>
              </button>

              <button
                type="button"
                onClick={() => handleCategoryChange('local')}
                className={`py-2 px-1 sm:px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer ${
                  activeCategory === 'local'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Clock className={`w-3.5 h-3.5 shrink-0 ${activeCategory === 'local' ? 'text-slate-950' : 'text-amber-400'}`} />
                <span className="truncate">Local Hourly</span>
              </button>

              <button
                type="button"
                onClick={() => handleCategoryChange('airport')}
                className={`py-2 px-1 sm:px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer ${
                  activeCategory === 'airport'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Plane className={`w-3.5 h-3.5 shrink-0 ${activeCategory === 'airport' ? 'text-slate-950' : 'text-amber-400'}`} />
                <span className="truncate">Airport</span>
              </button>
            </div>

            {/* Trip Type Sub-options */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-b border-slate-800/80 pb-3">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide mr-1">
                Trip Option:
              </span>

              {activeCategory === 'outstation' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleTripTypeChange('one-way')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTripType === 'one-way'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    One Way Drop
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTripTypeChange('round-trip')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTripType === 'round-trip'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    Round Trip (Return)
                  </button>
                </>
              )}

              {activeCategory === 'local' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleTripTypeChange('local-4hr-40km')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTripType === 'local-4hr-40km'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    4 Hr / 40 Km
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTripTypeChange('local-8hr-80km')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTripType === 'local-8hr-80km'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    8 Hr / 80 Km (Full Day)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTripTypeChange('local-12hr-120km')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTripType === 'local-12hr-120km'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    12 Hr / 120 Km
                  </button>
                </>
              )}

              {activeCategory === 'airport' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleTripTypeChange('to-airport')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTripType === 'to-airport'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    Drop to Airport
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTripTypeChange('from-airport')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTripType === 'from-airport'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    Pickup from Airport
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTripTypeChange('round-trip')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTripType === 'round-trip'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    Round Trip (Both Ways)
                  </button>
                </>
              )}
            </div>

            {/* Form Inputs Grid */}
            <form onSubmit={handleSearchCabs} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                {/* Pickup City */}
                <div className="sm:col-span-1 lg:col-span-5 relative">
                  <CityAutocomplete
                    label={activeCategory === 'airport' && activeTripType === 'from-airport' ? 'Airport Pickup' : 'From / Pickup City'}
                    value={draft.pickupCity}
                    onChange={(val) => updateDraft({ pickupCity: val })}
                    placeholder="Enter pickup city"
                    isAirport={activeCategory === 'airport' && activeTripType === 'from-airport'}
                    theme="dark"
                    required
                  />
                </div>

                {/* Swap Button (Desktop & Mobile) */}
                {activeCategory !== 'local' && (
                  <div className="hidden lg:flex lg:col-span-1 items-center justify-center pb-2">
                    <button
                      type="button"
                      onClick={handleSwapCities}
                      title="Swap Pickup and Destination"
                      className="w-8 h-8 rounded-full bg-slate-900 hover:bg-amber-500/20 border border-slate-700 text-slate-300 hover:text-amber-400 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Destination City */}
                <div className={`sm:col-span-1 ${activeCategory === 'local' ? 'lg:col-span-7' : 'lg:col-span-6'}`}>
                  {activeCategory === 'local' ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                        Disposal Coverage
                      </label>
                      <div className="px-3.5 py-2.5 bg-slate-900/90 border border-slate-700 rounded-xl text-xs sm:text-sm font-semibold text-amber-300 truncate">
                        City limits &amp; suburbs ({activeTripType === 'local-4hr-40km' ? '40 KM limit' : activeTripType === 'local-12hr-120km' ? '120 KM limit' : '80 KM limit'})
                      </div>
                    </div>
                  ) : (
                    <CityAutocomplete
                      label={activeCategory === 'airport' && activeTripType === 'to-airport' ? 'Airport Drop' : 'To / Destination City'}
                      value={draft.destinationCity}
                      onChange={(val) => updateDraft({ destinationCity: val })}
                      placeholder="Enter destination city"
                      isAirport={activeCategory === 'airport' && activeTripType === 'to-airport'}
                      theme="dark"
                      required
                    />
                  )}
                </div>
              </div>

              {/* Date & Time Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Pickup Date
                  </label>
                  <input
                    type="date"
                    value={draft.pickupDate}
                    min={new Date().toISOString().split('T')[0]}
                    onChange={(e) => updateDraft({ pickupDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900/90 border border-slate-700 rounded-xl text-xs sm:text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Pickup Time
                  </label>
                  <input
                    type="text"
                    value={draft.pickupTime}
                    onChange={(e) => updateDraft({ pickupTime: e.target.value })}
                    placeholder="07:00 AM"
                    className="w-full px-3 py-2 bg-slate-900/90 border border-slate-700 rounded-xl text-xs sm:text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
                  />
                </div>

                {activeTripType === 'round-trip' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Return Date
                      </label>
                      <input
                        type="date"
                        value={draft.returnDate || ''}
                        min={draft.pickupDate}
                        onChange={(e) => updateDraft({ returnDate: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-900/90 border border-slate-700 rounded-xl text-xs sm:text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Return Time
                      </label>
                      <input
                        type="text"
                        value={draft.returnTime || '07:00 PM'}
                        onChange={(e) => updateDraft({ returnTime: e.target.value })}
                        placeholder="07:00 PM"
                        className="w-full px-3 py-2 bg-slate-900/90 border border-slate-700 rounded-xl text-xs sm:text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
                      />
                    </div>
                  </>
                ) : (
                  <div className="col-span-2 flex flex-col justify-end">
                    <button
                      type="submit"
                      className="w-full py-2.5 sm:py-3 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm rounded-xl transition-all shadow-lg active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px]"
                    >
                      <span>Search Available Cabs</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {activeTripType === 'round-trip' && (
                <button
                  type="submit"
                  className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm rounded-xl transition-all shadow-lg active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
                >
                  <span>Search Round-Trip Cabs &amp; Fares</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </form>

            {/* Quick Hub Chips */}
            <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">Popular Hubs:</span>
              {quickCities.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updateDraft({ pickupCity: c })}
                  className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-slate-300 text-[11px] font-medium transition-colors border border-slate-800 cursor-pointer"
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Trust Micro-Row */}
            <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-300">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Choose Cash or secure online payment</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Free cancellation before the ride starts (online: call support)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Pay cash on ride or online with Razorpay</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Sections Below Full-Bleed Hero */}
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-12">

      {/* Recent Bookings Feed (Active customer engagement) */}
      {recentActiveBookings.length > 0 && (
        <section className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">Your Bookings</h2>
              <p className="text-[11px] sm:text-xs text-slate-500">Track operations status and driver dispatch</p>
            </div>
            <Link
              to="/bookings"
              className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-0.5"
            >
              <span>View All ({bookings.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {recentActiveBookings.map((bk) => (
              <Link
                key={bk.id}
                to={`/bookings/${bk.id}`}
                className="p-3 sm:p-3.5 rounded-xl border border-slate-200 hover:border-amber-400 bg-slate-50/60 hover:bg-amber-50/20 transition-all flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-800">{bk.id}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        bk.status === 'driver_assigned' || bk.status === 'in_progress'
                          ? 'bg-emerald-100 text-emerald-800'
                          : bk.status === 'completed'
                          ? 'bg-slate-200 text-slate-700'
                          : bk.status === 'cancelled'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {bk.status === 'in_progress' ? 'Ride in progress' : bk.status === 'driver_assigned' ? 'Driver Assigned' : bk.status === 'driver_offered' ? 'Awaiting driver acceptance' : bk.status === 'pending_payment' ? 'Payment Pending' : bk.status === 'completed' ? 'Completed' : bk.status === 'cancelled' ? 'Cancelled' : 'Pending'}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 truncate mt-1">
                    {bk.pickupCity} → {bk.destinationCity}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {bk.pickupDate} · {bk.vehicle.name}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-xs font-black text-slate-900 tabular-nums">
                    ₹{bk.fareBreakdown.totalFare.toLocaleString('en-IN')}
                  </div>
                  <span className="text-[10px] text-amber-600 font-bold block mt-1">Details →</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Maintained Fleet Showcase */}
      <section className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <div>
            <h2 className="text-base sm:text-xl font-extrabold text-slate-900 font-display">
              Our Maintained Chauffeur Fleet
            </h2>
            <p className="text-xs text-slate-500">Commercial yellow-plate vehicles with regular maintenance and safety audits</p>
          </div>
          <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Admin managed fleet</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {vehicleTypes.map((v) => (
            <div
              key={v.id}
              className="rounded-2xl border border-slate-200 p-3.5 flex flex-col justify-between bg-slate-50/50 hover:border-slate-300 transition-all"
            >
              <div>
                <div className="h-32 rounded-xl bg-white overflow-hidden border border-slate-200/80 flex items-center justify-center mb-3">
                  <img
                    src={v.image}
                    alt={v.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <h3 className="text-sm font-bold text-slate-900">{v.name}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{v.models}</p>
                <div className="flex items-center gap-2 mt-2 text-xs text-slate-600 font-medium">
                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3 text-slate-400" />
                    <span>{v.seatingCapacity}</span>
                  </span>
                  <span>·</span>
                  <span className="flex items-center gap-1">
                    <Briefcase className="w-3 h-3 text-slate-400" />
                    <span>{v.luggageCapacity}</span>
                  </span>
                  <span>·</span>
                  <span className="text-emerald-700 font-semibold">AC</span>
                </div>
              </div>

              <div className="mt-3.5 pt-2.5 border-t border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 block">Rate</span>
                  <span className="text-xs font-bold text-slate-900">₹{v.ratePerKm}/KM</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectFleetCar(v.id)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Book {v.name}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* The 4 Savaari Trust Pillars */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base sm:text-xl font-extrabold text-slate-900 font-display">
            Why Choose MaariGadi?
          </h2>
          <p className="text-xs text-slate-500">Built for travelers who prioritize safety, punctuality, and transparent billing</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
              <Award className="w-4 h-4 stroke-[2.2]" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Zero Surge Pricing</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              No artificial peak multipliers during heavy rains or festival rushes. Transparent per-km quotes.
            </p>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 stroke-[2.2]" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Verified Chauffeurs</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Driver applications are reviewed by the operations team before rides can be accepted.
            </p>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-600 flex items-center justify-center">
              <Clock className="w-4 h-4 stroke-[2.2]" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">24x7 Operations Room</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Real human team coordinating dispatch, expressway traffic diversions, and chauffeur punctuality.
            </p>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center">
              <Car className="w-4 h-4 stroke-[2.2]" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Sanitized Clean Cabs</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Every vehicle undergoes cabin sanitization, tire tread inspection, and AC performance checks.
            </p>
          </div>
        </div>
      </section>

      {/* How MaariGadi Works (Manual Chauffeur Dispatch) */}
      <section className="bg-slate-950 text-white rounded-2xl sm:rounded-3xl p-5 sm:p-7 border border-slate-800 space-y-5">
        <div className="text-center max-w-xl mx-auto space-y-1">
          <span className="text-[10px] uppercase font-bold tracking-widest text-amber-400">Simple 3-Step Process</span>
          <h2 className="text-lg sm:text-2xl font-extrabold font-display">How Your Ride Is Dispatched</h2>
          <p className="text-xs text-slate-400">
            Unlike algorithm aggregators, we personally verify driver and vehicle suitability for every booking.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-900/90 rounded-2xl p-4 border border-slate-800 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center">
              1
            </div>
            <h3 className="text-sm font-bold text-white">Enter Journey &amp; Pick Cab</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Select outstation, local, or airport. Pick from Sedan, Ertiga, Innova, or Tempo Traveller.
            </p>
          </div>

          <div className="bg-slate-900/90 rounded-2xl p-4 border border-slate-800 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center">
              2
            </div>
            <h3 className="text-sm font-bold text-white">Operations Team Reviews Route</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              The operations team reviews the request and assigns an approved driver.
            </p>
          </div>

          <div className="bg-slate-900/90 rounded-2xl p-4 border border-slate-800 space-y-2">
            <div className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center">
              3
            </div>
            <h3 className="text-sm font-bold text-white">Driver Arrives Punctually</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Check your booking details page for your driver's contact and vehicle information.
            </p>
          </div>
        </div>
      </section>

      {/* Driver Partner Banner (Strictly wrap-safe on mobile) */}
      {import.meta.env.VITE_CUSTOMER_ANDROID !== 'true' && <section className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-4 sm:p-6 border border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="space-y-1 text-center sm:text-left w-full sm:w-auto">
          <span className="text-[10px] uppercase font-bold tracking-widest text-amber-400">Driver Partner Program</span>
          <h3 className="text-base sm:text-lg font-bold">Own a commercial car or taxi fleet?</h3>
          <p className="text-xs text-slate-300 max-w-xl">
            Register your driver and vehicle details for review by the operations team.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto shrink-0">
          <Link
            to="/driver/signup"
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs text-center transition-colors shadow-sm"
          >
            Attach Taxi / Sign Up
          </Link>
          <Link
            to="/driver/login"
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs text-center transition-colors border border-slate-700"
          >
            Driver Login
          </Link>
        </div>
      </section>}

      {/* FAQ Accordion Section */}
      <section className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
            Frequently Asked Questions
          </h2>
          <p className="text-xs text-slate-500">Answers to common outstation and airport booking questions</p>
        </div>

        <div className="divide-y divide-slate-100">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="py-2.5">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between text-left gap-3 group py-1 cursor-pointer"
                >
                  <span className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-amber-600 transition-colors">
                    {faq.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${
                      isOpen ? 'rotate-180 text-amber-600' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed pr-2">
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Customer Helpline & Support Section */}
      <section className="p-4 sm:p-5 bg-amber-50/70 rounded-2xl border border-amber-200/80 flex flex-col sm:flex-row items-center justify-between gap-3.5">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 font-bold shadow-xs">
            <PhoneCall className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Need custom trip planning or assistance?</h3>
            <p className="text-xs text-slate-600">
              Our 24x7 travel desk assists with multi-city tours, wedding convoys, and emergency bookings.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <a
            href="tel:18002094234"
            className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <PhoneCall className="w-3.5 h-3.5 text-amber-400" />
            <span>Call 1800-209-4234</span>
          </a>
          <a
            href="https://wa.me/919820044234"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>WhatsApp Support</span>
          </a>
        </div>
      </section>
      </div>
    </div>
  );
};
