import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  CreditCard,
  Globe2,
  Layers,
  Lock,
  Mail,
  MapPin,
  Menu,
  Navigation,
  Package,
  Phone,
  Play,
  Radar,
  Rocket,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import LogiTrackLogo from '../../components/landing/LogiTrackLogo';
import ThreeErrorBoundary from '../../components/three/ThreeErrorBoundary';
import { AnimatedCounter, Tilt3DCard } from '../../components/motion/AnimatedPrimitives';
import { useAuth } from '../../context/AuthContext';
import { managerApi } from '../../services/domainServices';
import { resolveRoleHomePath } from '../../utils/formatters';

// Lazy-load the Three.js 3D scene so dashboard routes never download Three.js upfront
const ThreeLogisticsScene = lazy(() => import('../../components/landing/ThreeLogisticsScene'));

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'features', label: 'Features' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'contact', label: 'Contact' },
];

const PLATFORM_FEATURES = [
  {
    id: 'risk-prediction',
    title: 'AI-Powered Delivery Risk Prediction',
    badge: 'Implemented • Python ML',
    icon: BrainCircuit,
    accent: 'from-cyan-400 to-blue-500',
    description:
      'Evaluates shipment distance, parcel weight, stop count, deadline buffer, dispatch hour, and historical records using Scikit-learn classifiers to categorize deliveries as LOW, MEDIUM, or HIGH risk.',
    visualMetric: 'ROC-AUC Evaluated • 3 Risk Tiers',
    visualFill: '88%',
  },
  {
    id: 'intelligent-dispatch',
    title: 'Intelligent Dispatch Recommendations',
    badge: 'Implemented • Multi-Factor',
    icon: Sparkles,
    accent: 'from-sky-400 to-indigo-500',
    description:
      'Ranks verified online drivers by pickup proximity, vehicle payload capacity, active workload, and rating—generating actionable dispatch and reassignment suggestions for Manager approval.',
    visualMetric: 'Human-in-the-Loop Approval',
    visualFill: '92%',
  },
  {
    id: 'shipment-management',
    title: 'Shipment Management',
    badge: 'Implemented • End-to-End',
    icon: Package,
    accent: 'from-blue-400 to-cyan-500',
    description:
      'Manages the full parcel lifecycle from automated quote generation and booking through hub verification, dispatch, transit milestones, and OTP + photo Proof-of-Delivery.',
    visualMetric: '8 Validated Lifecycle States',
    visualFill: '100%',
  },
  {
    id: 'driver-management',
    title: 'Driver Management',
    badge: 'Implemented • Role Portal',
    icon: UserCheck,
    accent: 'from-emerald-400 to-teal-500',
    description:
      'Tracks driver license validity, verification status, online/offline availability, assignment acceptance, mobile route execution, and customer satisfaction ratings.',
    visualMetric: 'Dedicated Driver Portal',
    visualFill: '90%',
  },
  {
    id: 'fleet-management',
    title: 'Fleet and Vehicle Management',
    badge: 'Implemented • Capacity Guard',
    icon: Truck,
    accent: 'from-cyan-400 to-sky-600',
    description:
      'Maintains the enterprise vehicle registry across bikes, cargo vans, and heavy trucks with payload capacity enforcement, status monitoring, and fleet utilization analytics.',
    visualMetric: 'Bike • Van • Truck Registry',
    visualFill: '86%',
  },
  {
    id: 'delivery-tracking',
    title: 'Delivery Tracking',
    badge: 'Implemented • Live Map + PIN',
    icon: Navigation,
    accent: 'from-amber-400 to-orange-500',
    description:
      'Combines browser GPS Locate-Me, 6-digit India PIN post-office auto-fill, interactive OpenStreetMap routes, and authorized live driver tracking (browser & simulated GPS) that stops on delivery.',
    visualMetric: 'WebSocket + Polling Sync',
    visualFill: '94%',
  },
  {
    id: 'customer-management',
    title: 'Customer Management',
    badge: 'Implemented • Gmail OTP',
    icon: Users,
    accent: 'from-violet-400 to-blue-500',
    description:
      'Provides Gmail SMTP HTML Email OTP verification, separate smart pickup and destination address management with draggable map pins, PDF receipts, reviews, and support resolution.',
    visualMetric: 'Verified Customer Workspace',
    visualFill: '95%',
  },
  {
    id: 'payment-billing',
    title: 'Payment and Billing',
    badge: 'Implemented • Razorpay + COD',
    icon: CreditCard,
    accent: 'from-blue-500 to-emerald-400',
    description:
      'Calculates transparent distance, weight, and priority charges with Razorpay Checkout order creation, server-side HMAC-SHA256 signature verification, webhooks, COD option, and refund tracking.',
    visualMetric: 'Server-Verified Transactions',
    visualFill: '96%',
  },
];

const UPCOMING_ROADMAP = [
  {
    title: 'Live Third-Party Weather & Commercial Traffic Feeds',
    detail: 'Planned external API enrichment to supplement current rush-hour and historical ML features.',
  },
  {
    title: 'Hardware OBD-II & IoT Cold-Chain Vehicle Sensors',
    detail: 'Planned direct vehicle hardware telematics alongside existing browser and simulated GPS modes.',
  },
  {
    title: 'Automated Cross-Border Customs & Multi-Currency Billing',
    detail: 'Planned international freight documentation workflow beyond domestic INR / Razorpay operations.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Customer creates a shipment',
    role: 'Customer Portal',
    icon: Package,
    detail:
      'Customer detects pickup via browser GPS or 6-digit PIN auto-fill, sets destination on the interactive map, reviews instant fare calculation, and chooses Razorpay or Cash on Delivery.',
  },
  {
    step: '02',
    title: 'Manager assigns a suitable driver and vehicle',
    role: 'Manager Dispatch',
    icon: Truck,
    detail:
      'Operations Manager verifies parcel details and assigns an available verified driver and capacity-matched vehicle using AI suitability rankings.',
  },
  {
    step: '03',
    title: 'AI analyzes delivery risk',
    role: 'Python FastAPI Engine',
    icon: BrainCircuit,
    detail:
      'Scikit-learn regression and classification pipelines score ETA and delay probability from route distance, stops, parcel weight, deadline buffer, and dispatch hour.',
  },
  {
    step: '04',
    title: 'System identifies possible delivery delays',
    role: 'Proactive Risk Monitor',
    icon: AlertTriangle,
    detail:
      'Shipments crossing MEDIUM or HIGH delay thresholds—or exhibiting slow transit telemetry—are highlighted on the Manager Operations Dashboard.',
  },
  {
    step: '05',
    title: 'AI recommends corrective dispatch actions',
    role: 'Decision Support',
    icon: Route,
    detail:
      'LogiTrack proposes driver reassignment, priority escalation, or 2-Opt route re-sequencing so Managers can approve or reject actions with one click.',
  },
  {
    step: '06',
    title: 'Driver completes delivery and customer receives status updates',
    role: 'Live Tracking & POD',
    icon: CheckCircle2,
    detail:
      'Customer tracks the assigned driver on the map until doorstep OTP + photo Proof-of-Delivery completes the order and automatically ends live GPS sharing.',
  },
];

const AI_SCENARIO_PREVIEWS = [
  {
    code: 'SAMPLE-EXP-104',
    corridor: 'Bengaluru Hub → Whitefield Tech Park',
    distance: '24.6 km • 4 stops',
    riskLevel: 'HIGH RISK',
    riskScore: 0.78,
    riskPercent: 78,
    riskBadgeClass: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
    predictedDelay: '+26 min projected vs. SLA',
    driverRec: 'Arjun Singh (Van • 4.9★ • 1.8 km away)',
    vehicleRec: 'Cargo Van • 850 kg capacity (Available)',
    altAction: 'Escalate to Express Corridor + Re-sequence 2-Opt Stop #2',
    alertText: 'Peak-hour dispatch window + tight SLA buffer detected by Risk Classifier.',
    bars: [78, 94, 62, 51],
  },
  {
    code: 'SAMPLE-STD-209',
    corridor: 'Noida Sector 62 → Connaught Place',
    distance: '19.2 km • 2 stops',
    riskLevel: 'MEDIUM RISK',
    riskScore: 0.44,
    riskPercent: 44,
    riskBadgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    predictedDelay: '+9 min buffer margin',
    driverRec: 'David Kumar (Van • 4.8★ • 2.4 km away)',
    vehicleRec: 'Maruti Eeco Cargo • 42% load utilized',
    altAction: 'Maintain current driver; monitor midpoint telemetry checkpoint',
    alertText: 'Moderate schedule buffer; automated checkpoint alert armed.',
    bars: [65, 86, 72, 58],
  },
  {
    code: 'SAMPLE-SMD-318',
    corridor: 'Mumbai BKC → Lower Parel',
    distance: '9.4 km • 1 stop',
    riskLevel: 'LOW RISK',
    riskScore: 0.12,
    riskPercent: 12,
    riskBadgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    predictedDelay: 'On schedule (18 min early buffer)',
    driverRec: 'Mohammed Irfan (Bike • 4.9★ • 0.9 km away)',
    vehicleRec: 'Express Two-Wheeler • Optimal for <15 kg parcel',
    altAction: 'No intervention required — direct express lane active',
    alertText: 'All SLA, capacity, and proximity indicators nominal.',
    bars: [92, 74, 80, 68],
  },
];

const NETWORK_CORRIDORS = [
  { name: 'Delhi NCR Hub', coords: '28.63° N, 77.22° E', role: 'Northern Dispatch Gateway', tone: 'bg-cyan-400' },
  { name: 'Mumbai BKC Corridor', coords: '19.06° N, 72.87° E', role: 'Western Express Port Link', tone: 'bg-blue-400' },
  { name: 'Bengaluru Tech Hub', coords: '12.93° N, 77.62° E', role: 'Southern AI Operations Node', tone: 'bg-amber-400' },
  { name: 'Noida Sector 62', coords: '28.62° N, 77.36° E', role: 'Primary Fulfillment Center', tone: 'bg-emerald-400' },
];

const LEGAL_CONTENT = {
  privacy: {
    title: 'LogiTrack Privacy & Location Data Policy',
    points: [
      'Explicit Customer Consent: Browser GPS ("Use My Current Location") is triggered strictly when you click the button and grant permission—never silently on page load.',
      'Scoped Live Delivery Tracking: Driver telemetry is visible only to authorized operations staff and the owning customer while a shipment is in active transit, and stops immediately once delivered or cancelled.',
      'Credential & Payment Security: Passwords and OTP tokens are hashed server-side; Razorpay secret keys and Gmail SMTP credentials remain strictly in backend environment variables.',
    ],
  },
  terms: {
    title: 'LogiTrack Platform Terms & Academic Notice',
    points: [
      'Role-Based Access: Access to Admin, Manager, Driver, and Customer portals is governed by JWT authentication and server-enforced role guards.',
      'AI Decision Support: Delivery ETA, risk scores, and dispatch suggestions are assistive machine-learning outputs designed for human-in-the-loop operational review.',
      'Payment Processing: Online transactions run in Razorpay Test Mode with backend HMAC-SHA256 signature verification alongside Cash on Delivery support.',
    ],
  },
};

export default function LandingPage() {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const pageRef = useRef(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('home');
  const [heroScroll, setHeroScroll] = useState(0);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(2);
  const [selectedScenarioIdx, setSelectedScenarioIdx] = useState(0);
  const [liveStats, setLiveStats] = useState(null);
  const [quickTrackCode, setQuickTrackCode] = useState('');
  const [legalModalKey, setLegalModalKey] = useState(null);

  const dashboardPath = isAuthenticated && user ? resolveRoleHomePath(user.role) : null;

  // GSAP ScrollTrigger choreography + Parallax background depth (cleaned up cleanly via gsap.context)
  useEffect(() => {
    if (reduceMotion || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      // 1. Background glow orbs parallax across vertical scroll
      gsap.to('.lt-parallax-orb-a', {
        yPercent: 35,
        xPercent: 10,
        ease: 'none',
        scrollTrigger: {
          trigger: pageRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1.2,
        },
      });
      gsap.to('.lt-parallax-orb-b', {
        yPercent: -28,
        xPercent: -12,
        ease: 'none',
        scrollTrigger: {
          trigger: pageRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1.4,
        },
      });

      // 2. Section B (Features): Staggered 3D scale/rise reveal
      gsap.from('.lt-feature-card', {
        y: 36,
        opacity: 0,
        scale: 0.96,
        duration: 0.65,
        stagger: 0.08,
        ease: 'power3.out',
        immediateRender: false,
        scrollTrigger: {
          trigger: '#features',
          start: 'top 82%',
          toggleActions: 'play none none reverse',
        },
      });

      // 3. Section C (How It Works): Scrubbed horizontal workflow runner + staggered steps
      gsap.to('.lt-workflow-truck-runner', {
        xPercent: 860,
        ease: 'none',
        scrollTrigger: {
          trigger: '#how-it-works',
          start: 'top 75%',
          end: 'bottom 45%',
          scrub: 0.9,
        },
      });

      gsap.from('.lt-workflow-card', {
        y: 30,
        opacity: 0,
        duration: 0.58,
        stagger: 0.09,
        ease: 'power2.out',
        immediateRender: false,
        scrollTrigger: {
          trigger: '#how-it-works',
          start: 'top 80%',
          toggleActions: 'play none none reverse',
        },
      });

      // 4. Section D (AI Intelligence): Split horizontal entrance
      gsap.from('.lt-ai-left', {
        x: -36,
        opacity: 0,
        duration: 0.72,
        ease: 'power3.out',
        immediateRender: false,
        scrollTrigger: {
          trigger: '#ai-intelligence',
          start: 'top 82%',
          toggleActions: 'play none none reverse',
        },
      });
      gsap.from('.lt-ai-right', {
        x: 36,
        opacity: 0,
        duration: 0.72,
        ease: 'power3.out',
        immediateRender: false,
        scrollTrigger: {
          trigger: '#ai-intelligence',
          start: 'top 82%',
          toggleActions: 'play none none reverse',
        },
      });

      // 5. Section E (Logistics Network & Counters): Scale-in metric cards
      gsap.from('.lt-stat-card', {
        y: 28,
        opacity: 0,
        duration: 0.55,
        stagger: 0.1,
        ease: 'power2.out',
        immediateRender: false,
        scrollTrigger: {
          trigger: '#metrics',
          start: 'top 84%',
          toggleActions: 'play none none reverse',
        },
      });

      // 6. Section A (About LogiTrack): Scroll-triggered vertical slide & floating card pop
      gsap.from('.lt-about-point', {
        x: -24,
        opacity: 0,
        duration: 0.5,
        stagger: 0.08,
        ease: 'power2.out',
        immediateRender: false,
        scrollTrigger: {
          trigger: '#about',
          start: 'top 82%',
          toggleActions: 'play none none reverse',
        },
      });

      // 7. Section F & G (CTA + Footer): Elevation reveal
      gsap.from('.lt-cta-box', {
        y: 34,
        scale: 0.97,
        opacity: 0,
        duration: 0.7,
        ease: 'power3.out',
        immediateRender: false,
        scrollTrigger: {
          trigger: '#cta',
          start: 'top 86%',
          toggleActions: 'play none none reverse',
        },
      });

      gsap.from('.lt-footer-col', {
        y: 22,
        opacity: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: 'power2.out',
        immediateRender: false,
        scrollTrigger: {
          trigger: '#contact',
          start: 'top 90%',
          toggleActions: 'play none none reverse',
        },
      });
    }, pageRef);

    return () => ctx.revert();
  }, [reduceMotion]);

  // Track hero scroll ratio for smooth 3D camera transitions + active sticky nav indicator
  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY || 0;
      const vh = Math.max(window.innerHeight || 800, 1);
      setHeroScroll(Math.min(y / vh, 1));

      const sectionOrder = ['contact', 'about', 'how-it-works', 'features', 'home'];
      for (const id of sectionOrder) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 160) {
            setActiveNav(id);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Auto-cycle workflow highlight step unless reduced motion is preferred
  useEffect(() => {
    if (reduceMotion) return undefined;
    const timer = setInterval(() => {
      setActiveWorkflowIdx((prev) => (prev + 1) % WORKFLOW_STEPS.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [reduceMotion]);

  // Fetch live backend metrics ONLY after AuthContext verifies the session is active
  // for a Manager/Admin; anonymous visitors see transparently labeled illustrative demo metrics.
  useEffect(() => {
    if (!authLoading && isAuthenticated && (user?.role === 'MANAGER' || user?.role === 'ADMIN')) {
      managerApi
        .getDashboard()
        .then((data) => {
          if (data && typeof data.totalShipments === 'number') {
            setLiveStats(data);
          }
        })
        .catch(() => {
          setLiveStats(null);
        });
    }
  }, [authLoading, isAuthenticated, user]);

  const scrollToSection = (sectionId) => {
    setActiveNav(sectionId);
    setMobileMenuOpen(false);
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const handleQuickTrackSubmit = (e) => {
    e.preventDefault();
    const cleaned = quickTrackCode.trim().toUpperCase();
    navigate(cleaned ? `/track/${encodeURIComponent(cleaned)}` : '/track');
  };

  const activeScenario = AI_SCENARIO_PREVIEWS[selectedScenarioIdx];

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#040b18] text-slate-100 selection:bg-cyan-500 selection:text-slate-950"
    >
      {/* ==================== STICKY GLASS NAVIGATION BAR ==================== */}
      <header className="sticky top-0 z-50 border-b border-cyan-400/15 bg-[#040b18]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('home');
            }}
            aria-label="LogiTrack Home"
            className="transition-transform hover:scale-[1.02]"
          >
            <LogiTrackLogo />
          </a>

          {/* Desktop Center Glass Pill Nav with Framer Motion Active Indicator */}
          <nav
            aria-label="Primary Navigation"
            className="lt-glass-pill hidden items-center gap-1 rounded-full px-2 py-1.5 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const isCurrent = activeNav === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.id);
                  }}
                  className={`relative rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide transition ${
                    isCurrent ? 'text-cyan-200' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {isCurrent && (
                    <motion.span
                      layoutId="lt-nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-full bg-cyan-500/20 shadow-[inset_0_0_12px_rgba(56,189,248,0.28)]"
                    />
                  )}
                  {item.label}
                  {isCurrent && (
                    <span className="absolute inset-x-3 -bottom-1 h-0.5 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 shadow-[0_0_10px_#38bdf8]" />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Desktop Auth & Dashboard Actions */}
          <div className="hidden items-center gap-2.5 md:flex">
            {dashboardPath && (
              <Link
                to={dashboardPath}
                className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
              >
                Dashboard →
              </Link>
            )}
            <Link
              to="/login"
              className="rounded-full border border-cyan-400/30 bg-slate-900/70 px-5 py-2 text-xs font-bold text-slate-100 transition hover:scale-[1.03] hover:border-cyan-300 hover:bg-slate-800/90 hover:text-cyan-200"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="rounded-full bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400 px-5 py-2 text-xs font-extrabold text-white shadow-[0_0_24px_rgba(56,189,248,0.45)] transition hover:scale-[1.03] hover:brightness-110"
            >
              Register
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex items-center justify-center rounded-xl border border-cyan-400/25 bg-slate-900/80 p-2 text-slate-200 hover:text-cyan-300 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Animated Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden border-t border-cyan-400/15 bg-[#061024]/95 px-4 py-4 backdrop-blur-xl md:hidden"
            >
              <div className="flex flex-col gap-1.5">
                {NAV_ITEMS.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(item.id);
                    }}
                    className={`rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      activeNav === item.id
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </a>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-800 pt-4">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center rounded-xl border border-cyan-400/35 bg-slate-900 py-2.5 text-xs font-bold text-white"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-2.5 text-xs font-extrabold text-white"
                >
                  Register
                </Link>
                {dashboardPath && (
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileMenuOpen(false)}
                    className="col-span-2 flex items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-2.5 text-xs font-bold text-emerald-300"
                  >
                    Return to {user?.role} Dashboard →
                  </Link>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* ==================== FULL-SCREEN 3D HERO SECTION ==================== */}
      <section
        id="home"
        className="relative flex min-h-[calc(100vh-68px)] flex-col justify-between overflow-hidden"
      >
        {/* Scroll-Parallax Ambient Glow Backdrops */}
        <div
          aria-hidden="true"
          className="lt-parallax-orb-a pointer-events-none absolute -left-32 top-8 h-96 w-96 rounded-full bg-blue-600/20 blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="lt-parallax-orb-b pointer-events-none absolute right-0 top-12 h-[440px] w-[440px] rounded-full bg-cyan-500/15 blur-[130px]"
        />

        {/* Upper Hero Split: Staggered Framer Motion Copy + Interactive 3D Environment */}
        <div className="relative mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-8 px-4 pt-8 pb-6 sm:px-6 lg:grid-cols-12 lg:gap-6 lg:px-8 lg:pt-10">
          {/* Left Hero Copy */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-20 space-y-6 lg:col-span-6"
          >
            <div className="lt-glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-cyan-300 shadow-[0_0_24px_rgba(56,189,248,0.2)]">
              <Zap className="h-3.5 w-3.5 text-cyan-400" />
              <span>AI-Powered Logistics Platform</span>
            </div>

            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl xl:text-[3.5rem]">
              Move Every Delivery Smarter with{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500 bg-clip-text text-transparent">
                LogiTrack
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              An intelligent logistics management platform that connects shipments, drivers,
              vehicles, and customers through smart automation and predictive delivery intelligence.
            </p>

            {/* Primary Hero CTAs */}
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                to="/register"
                className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400 px-6 py-3.5 text-sm font-extrabold text-white shadow-[0_0_32px_rgba(56,189,248,0.52)] transition hover:scale-[1.03] hover:brightness-110"
              >
                <Rocket className="h-4 w-4" />
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>

              <Link
                to="/login"
                className="lt-glass-pill inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold text-white transition hover:scale-[1.02] hover:border-cyan-300/60 hover:bg-slate-800/80"
              >
                <Lock className="h-4 w-4 text-cyan-300" />
                <span>Login</span>
              </Link>

              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="lt-glass-pill inline-flex items-center gap-2 rounded-full px-5 py-3.5 text-sm font-semibold text-slate-200 transition hover:scale-[1.02] hover:border-cyan-300/50 hover:text-cyan-200"
              >
                <Play className="h-3.5 w-3.5 fill-cyan-400 text-cyan-400" />
                <span>Explore Platform</span>
              </button>
            </div>

            {/* Unified Role Architecture Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-slate-400">
              <span className="font-semibold text-slate-300">Unified 4-Role Architecture:</span>
              {['Admin', 'Manager', 'Driver', 'Customer'].map((role) => (
                <span
                  key={role}
                  className="rounded-md border border-slate-700/80 bg-slate-900/75 px-2.5 py-1 font-medium text-cyan-200/90 transition hover:border-cyan-400/50"
                >
                  {role}
                </span>
              ))}
            </div>
          </motion.div>

          {/* Right Interactive 3D Logistics Digital Twin */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.96, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.78, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 h-[390px] w-full overflow-hidden rounded-3xl border border-cyan-400/30 bg-[#050e21]/85 shadow-[0_0_80px_-15px_rgba(14,165,233,0.45)] sm:h-[460px] lg:col-span-6 lg:h-[520px]"
          >
            <ThreeErrorBoundary
              fallback={
                <div className="flex h-full w-full items-center justify-center bg-[#050e21] text-xs text-cyan-300">
                  Interactive 3D Logistics Corridor Active
                </div>
              }
            >
              <Suspense
                fallback={
                  <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#050e21] text-xs text-cyan-300">
                    <div className="h-9 w-9 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
                    <span>Initializing 3D Logistics Corridor...</span>
                  </div>
                }
              >
                <ThreeLogisticsScene scrollProgress={heroScroll} />
              </Suspense>
            </ThreeErrorBoundary>
          </motion.div>
        </div>

        {/* Lower Hero Glass Dock */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-20 mx-auto w-full max-w-7xl px-4 pb-8 sm:px-6 lg:px-8"
        >
          <div className="lt-glass-panel lt-glow-border rounded-2xl p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                Our Key Platform Modules
              </span>
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="text-xs font-semibold text-slate-300 transition hover:text-cyan-300"
              >
                View specifications →
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
              {PLATFORM_FEATURES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => scrollToSection('features')}
                    className="group flex flex-col items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-950/50 px-2.5 py-3 text-center transition duration-200 hover:-translate-y-1 hover:border-cyan-400/50 hover:bg-cyan-500/10"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 transition duration-200 group-hover:scale-110 group-hover:bg-cyan-400/25">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-200">
                      {mod.title.replace('AI-Powered ', '').replace('Recommendations', '').trim()}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-4 text-xs sm:grid-cols-4">
              <div className="flex items-center gap-2.5">
                <Globe2 className="h-5 w-5 shrink-0 text-cyan-400" />
                <div>
                  <p className="font-bold text-white">Smart Geolocation</p>
                  <p className="text-[11px] text-slate-400">GPS Locate-Me &amp; 6-Digit India PIN</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Truck className="h-5 w-5 shrink-0 text-sky-400" />
                <div>
                  <p className="font-bold text-white">Coordinated Dispatch</p>
                  <p className="text-[11px] text-slate-400">2-Opt Routes &amp; Fleet Matching</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-bold text-white">Verified Security</p>
                  <p className="text-[11px] text-slate-400">JWT, Gmail OTP &amp; Razorpay HMAC</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <TrendingUp className="h-5 w-5 shrink-0 text-blue-400" />
                <div>
                  <p className="font-bold text-white">Smarter Logistics</p>
                  <p className="text-[11px] text-slate-400">Scikit-Learn ETA &amp; Risk Engine</p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ==================== SECTION B: 3D INTERACTIVE FEATURES SECTION ==================== */}
      <section id="features" className="lt-grid-backdrop relative border-t border-slate-800/80 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="lt-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-cyan-300">
              <Layers className="h-3.5 w-3.5" /> Enterprise Logistics Suite
            </span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Eight Integrated Modules Powering Every Shipment
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Hover over any module for 3D depth. Built end-to-end on React, Spring Boot, MySQL, and
              Python FastAPI—connecting dispatchers, drivers, vehicles, and customers.
            </p>
          </div>

          <div className="lt-perspective mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PLATFORM_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <Tilt3DCard
                  key={feat.id}
                  maxTilt={7}
                  className="lt-feature-card lt-glass-panel lt-glow-border group flex flex-col justify-between rounded-2xl p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${feat.accent} text-slate-950 shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3`}
                      >
                        <Icon className="h-5 w-5 stroke-[2.2]" />
                      </span>
                      <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        {feat.badge}
                      </span>
                    </div>

                    <h3 className="mt-5 text-base font-extrabold text-white transition-colors group-hover:text-cyan-200">
                      {feat.title}
                    </h3>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                      {feat.description}
                    </p>
                  </div>

                  {/* Interactive Telemetry Bar */}
                  <div className="mt-6 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-cyan-300">{feat.visualMetric}</span>
                      <Activity className="h-3.5 w-3.5 text-cyan-400" />
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${feat.accent} transition-all duration-500 group-hover:brightness-125`}
                        style={{ width: feat.visualFill }}
                      />
                    </div>
                  </div>
                </Tilt3DCard>
              );
            })}
          </div>

          {/* Transparent Planned / Upcoming Features Notice */}
          <div className="mt-12 rounded-2xl border border-amber-400/25 bg-slate-900/65 p-6 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-amber-300" />
                <h3 className="text-sm font-bold text-white">
                  Future Roadmap (Transparently Labeled as Upcoming)
                </h3>
              </div>
              <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                Upcoming • Not Claimed as Completed
              </span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {UPCOMING_ROADMAP.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs transition hover:border-amber-400/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-200">{item.title}</span>
                    <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      UPCOMING
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-400">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION C: HOW LOGITRACK WORKS (GSAP ANIMATED WORKFLOW) ==================== */}
      <section id="how-it-works" className="relative border-t border-slate-800/80 bg-[#050e20] py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="lt-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-cyan-300">
              <Route className="h-3.5 w-3.5" /> Connected Operations Lifecycle
            </span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              How LogiTrack Works
            </h2>
            <p className="mt-3 text-sm text-slate-300 sm:text-base">
              Six synchronized stages connecting customer booking, AI risk intelligence, manager
              dispatch, and doorstep completion.
            </p>
          </div>

          {/* Animated Delivery Corridor Track + Scroll-Scrubbed Moving Truck Badge */}
          <div className="relative mt-14">
            <div className="relative hidden overflow-hidden rounded-full border border-slate-800 bg-slate-950/70 px-4 py-2 lg:block">
              <svg
                aria-hidden="true"
                viewBox="0 0 1200 32"
                className="pointer-events-none h-7 w-full"
              >
                <line x1="20" y1="16" x2="1180" y2="16" stroke="#1E293B" strokeWidth="3" />
                <line
                  x1="20"
                  y1="16"
                  x2="1180"
                  y2="16"
                  stroke="#38BDF8"
                  strokeWidth="3"
                  className="lt-animate-dash"
                />
              </svg>
              <div
                aria-hidden="true"
                className="lt-workflow-truck-runner absolute left-3 top-1.5 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-400 px-3 py-1 text-[10px] font-extrabold text-white shadow-[0_0_18px_rgba(56,189,248,0.65)]"
              >
                <Truck className="h-3.5 w-3.5" /> ACTIVE PARCEL FLOW
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {WORKFLOW_STEPS.map((wf, idx) => {
                const Icon = wf.icon;
                const isHighlighted = activeWorkflowIdx === idx;
                return (
                  <button
                    key={wf.step}
                    type="button"
                    onClick={() => setActiveWorkflowIdx(idx)}
                    className={`lt-workflow-card lt-glass-panel group rounded-2xl p-6 text-left transition duration-300 hover:-translate-y-1 ${
                      isHighlighted
                        ? 'border-cyan-400/80 shadow-[0_0_36px_rgba(56,189,248,0.28)]'
                        : 'hover:border-cyan-400/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 rounded-full bg-cyan-500/15 px-3 py-1 font-mono text-xs font-extrabold text-cyan-300">
                        STEP {wf.step}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">{wf.role}</span>
                    </div>

                    <div className="mt-4 flex items-start gap-3.5">
                      <span
                        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition duration-300 group-hover:scale-110 ${
                          isHighlighted
                            ? 'border-cyan-300 bg-cyan-400/20 text-cyan-200'
                            : 'border-slate-700 bg-slate-900 text-cyan-400'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="text-sm font-extrabold text-white">{wf.title}</h3>
                        <p className="mt-2 text-xs leading-relaxed text-slate-300">{wf.detail}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION D: AI INTELLIGENCE COMMAND CENTER ==================== */}
      <section
        id="ai-intelligence"
        className="lt-grid-backdrop relative border-t border-slate-800/80 py-20 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            {/* Left AI Narrative & 6 Capabilities */}
            <div className="lt-ai-left space-y-6 lg:col-span-5">
              <span className="lt-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-cyan-300">
                <Cpu className="h-3.5 w-3.5" /> Predictive Logistics Intelligence
              </span>

              <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
                Predict Problems Before They Become Delivery Delays.
              </h2>

              <p className="text-sm leading-relaxed text-slate-300">
                LogiTrack pairs a Python FastAPI machine-learning microservice with Spring Boot
                dispatch orchestration—evaluating schedule risk and surfacing concrete driver and
                route recommendations before SLAs slip.
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  {
                    title: 'Delivery risk assessment',
                    desc: 'LOW, MEDIUM, and HIGH risk classification with probability scores.',
                  },
                  {
                    title: 'Predicted delivery delays',
                    desc: 'Gradient Boosting ETA regression compared against promised deadlines.',
                  },
                  {
                    title: 'Intelligent driver recommendations',
                    desc: 'Suitability scoring across proximity, rating, and active assignments.',
                  },
                  {
                    title: 'Vehicle availability analysis',
                    desc: 'Real-time payload capacity checks across bikes, vans, and trucks.',
                  },
                  {
                    title: 'Alternative dispatch recommendations',
                    desc: '2-Opt stop re-sequencing, priority escalation, and reassignment.',
                  },
                  {
                    title: 'Operational alerts',
                    desc: 'Instant telemetry anomaly and high-risk shipment notifications.',
                  },
                ].map((cap) => (
                  <div
                    key={cap.title}
                    className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 transition hover:border-cyan-400/40"
                  >
                    <p className="flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      {cap.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{cap.desc}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-cyan-400/25 bg-cyan-950/25 px-4 py-3 text-[11px] leading-relaxed text-slate-300">
                <strong className="text-cyan-300">Model Transparency:</strong> Predictions use route
                distance, parcel weight, stop count, deadline buffer, rush-hour/weekend dispatch
                timing, historical delivery records, and browser/simulated GPS—without claiming live
                external weather or commercial traffic feeds.
              </div>
            </div>

            {/* Right Interactive 3D Command Center Mockup */}
            <div className="lt-ai-right lt-perspective lg:col-span-7">
              <Tilt3DCard
                maxTilt={4}
                className="lt-glass-panel lt-glow-border overflow-hidden rounded-3xl p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                    <span className="ml-2 font-mono text-xs font-bold text-cyan-300">
                      AI Risk &amp; Dispatch Command Illustration
                    </span>
                  </div>
                  <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
                    Illustrative Walkthrough
                  </span>
                </div>

                {/* Interactive Scenario Selector Tabs */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {AI_SCENARIO_PREVIEWS.map((sc, i) => (
                    <button
                      key={sc.code}
                      type="button"
                      onClick={() => setSelectedScenarioIdx(i)}
                      className={`rounded-lg px-3 py-1.5 font-mono text-xs font-bold transition ${
                        selectedScenarioIdx === i
                          ? 'border border-cyan-400/60 bg-cyan-500/20 text-cyan-200 shadow-[0_0_14px_rgba(56,189,248,0.25)]'
                          : 'border border-slate-800 bg-slate-900/80 text-slate-400 hover:text-white'
                      }`}
                    >
                      {sc.code}
                    </button>
                  ))}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeScenario.code}
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.22 }}
                  >
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
                      <div className="rounded-2xl border border-slate-800 bg-[#040c1d] p-4 md:col-span-7">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-200">{activeScenario.corridor}</span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${activeScenario.riskBadgeClass}`}
                          >
                            {activeScenario.riskLevel} ({activeScenario.riskScore})
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">{activeScenario.distance}</p>

                        {/* Animated Vector Route Corridor + Risk Progress Gauge */}
                        <svg
                          viewBox="0 0 360 135"
                          className="mt-3 h-32 w-full rounded-xl bg-[#061229]"
                          aria-label="Animated AI Freight Corridor Illustration"
                        >
                          <g stroke="#0f294a" strokeWidth="1">
                            <line x1="0" y1="35" x2="360" y2="35" />
                            <line x1="0" y1="70" x2="360" y2="70" />
                            <line x1="0" y1="105" x2="360" y2="105" />
                            <line x1="90" y1="0" x2="90" y2="135" />
                            <line x1="180" y1="0" x2="180" y2="135" />
                            <line x1="270" y1="0" x2="270" y2="135" />
                          </g>
                          <path
                            d="M32 104 Q 118 26, 195 72 T 328 34"
                            fill="none"
                            stroke="#0ea5e9"
                            strokeOpacity="0.28"
                            strokeWidth="6"
                          />
                          <path
                            d="M32 104 Q 118 26, 195 72 T 328 34"
                            fill="none"
                            stroke="#67e8f9"
                            strokeWidth="2.5"
                            className="lt-animate-dash"
                          />
                          <circle cx="32" cy="104" r="5.5" fill="#38bdf8" />
                          <circle cx="195" cy="72" r="5" fill="#fbbf24" />
                          <circle cx="328" cy="34" r="6" fill="#22d3ee" />
                        </svg>

                        <div className="mt-3 flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Predicted Schedule Variance:</span>
                          <span className="font-bold text-cyan-300">{activeScenario.predictedDelay}</span>
                        </div>
                      </div>

                      {/* Mini Fleet & Alert Visualization */}
                      <div className="flex flex-col justify-between gap-3 md:col-span-5">
                        <div className="rounded-2xl border border-slate-800 bg-[#040c1d] p-4">
                          <p className="text-[11px] font-bold text-slate-300">
                            Vehicle Availability Snapshot
                          </p>
                          <div className="mt-3 flex h-20 items-end gap-2.5">
                            {[
                              { label: 'Bikes', h: activeScenario.bars[0], color: 'bg-cyan-400' },
                              { label: 'Vans', h: activeScenario.bars[1], color: 'bg-sky-500' },
                              { label: 'Trucks', h: activeScenario.bars[2], color: 'bg-blue-600' },
                              { label: 'Reserve', h: activeScenario.bars[3], color: 'bg-indigo-500' },
                            ].map((bar) => (
                              <div
                                key={bar.label}
                                className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                              >
                                <div className="flex h-full w-full items-end rounded-t-md bg-slate-800/80 p-0.5">
                                  <div
                                    className={`w-full rounded-t transition-all duration-500 ${bar.color}`}
                                    style={{ height: `${bar.h}%` }}
                                  />
                                </div>
                                <span className="text-[10px] text-slate-400">{bar.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-2xl border border-slate-800 bg-[#040c1d] p-3.5 text-xs">
                          <div className="flex items-center gap-2 font-bold text-amber-300">
                            <Radar className="h-4 w-4 shrink-0 animate-pulse" />
                            <span>Operational Alert</span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-300">{activeScenario.alertText}</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                      <div className="rounded-xl border border-cyan-400/20 bg-slate-900/75 p-3">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Recommended Driver
                        </p>
                        <p className="mt-1 font-semibold text-white">{activeScenario.driverRec}</p>
                      </div>
                      <div className="rounded-xl border border-cyan-400/20 bg-slate-900/75 p-3">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Vehicle Match
                        </p>
                        <p className="mt-1 font-semibold text-white">{activeScenario.vehicleRec}</p>
                      </div>
                      <div className="rounded-xl border border-cyan-400/20 bg-slate-900/75 p-3">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Recommended Action
                        </p>
                        <p className="mt-1 font-semibold text-cyan-300">{activeScenario.altAction}</p>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </Tilt3DCard>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION E: LOGISTICS NETWORK & ANIMATED COUNTERS ==================== */}
      <section id="metrics" className="border-t border-slate-800/80 bg-[#050e20] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="lt-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-cyan-300">
                <Globe2 className="h-3.5 w-3.5" /> Connected Logistics Network &amp; Indicators
              </span>
              <h2 className="mt-3 text-2xl font-extrabold text-white sm:text-3xl">
                Platform Telemetry &amp; Multi-Hub Network Coverage
              </h2>
            </div>

            <span
              className={`rounded-full border px-3.5 py-1.5 text-xs font-bold ${
                liveStats
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
              }`}
            >
              {liveStats
                ? 'Live Connected Backend Dataset'
                : 'Illustrative Sample Demo Metrics (Seeded Test Dataset)'}
            </span>
          </div>

          {/* Animated Scroll Counters */}
          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lt-stat-card lt-glass-panel lt-glow-border rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  {liveStats ? 'Total Tracked Shipments' : 'Sample Demo Shipments'}
                </span>
                <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  {liveStats ? 'LIVE DB' : 'DEMO SAMPLE'}
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-white">
                <AnimatedCounter
                  value={liveStats ? liveStats.totalShipments : 25}
                  suffix={liveStats ? '' : '+'}
                />
              </p>
              <p className="mt-2 text-xs text-slate-400">
                {liveStats
                  ? `${liveStats.activeInTransitShipments ?? 0} currently in active transit`
                  : 'Demo Label: Seeded multi-city test orders'}
              </p>
            </div>

            <div className="lt-stat-card lt-glass-panel lt-glow-border rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  {liveStats ? 'Fleet Utilization Rate' : 'Sample Fleet Utilization'}
                </span>
                <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  {liveStats ? 'LIVE DB' : 'DEMO SAMPLE'}
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-white">
                <AnimatedCounter
                  value={
                    liveStats && liveStats.fleetUtilizationPercent != null
                      ? Number(liveStats.fleetUtilizationPercent)
                      : 78.5
                  }
                  decimals={1}
                  suffix="%"
                />
              </p>
              <p className="mt-2 text-xs text-slate-400">
                {liveStats
                  ? `${liveStats.onlineDrivers ?? 0} verified drivers online`
                  : 'Demo Label: Simulated dispatch benchmark'}
              </p>
            </div>

            <div className="lt-stat-card lt-glass-panel lt-glow-border rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">Role-Based Portals</span>
                <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  ARCHITECTURE
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-white">
                <AnimatedCounter value={4} suffix=" Roles" />
              </p>
              <p className="mt-2 text-xs text-slate-400">
                Admin, Manager, Driver &amp; Customer workspaces
              </p>
            </div>

            <div className="lt-stat-card lt-glass-panel lt-glow-border rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">
                  Security &amp; Verification
                </span>
                <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  VERIFIED CODE
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-white">HMAC + JWT</p>
              <p className="mt-2 text-xs text-slate-400">
                BCrypt-12, Gmail SMTP OTP &amp; Razorpay signature check
              </p>
            </div>
          </div>

          {/* Interactive Hub Corridor Cards */}
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {NETWORK_CORRIDORS.map((node) => (
              <div
                key={node.name}
                className="flex items-center gap-3 rounded-2xl border border-slate-800/90 bg-slate-950/60 p-4 transition hover:border-cyan-400/45"
              >
                <span className={`h-3 w-3 shrink-0 rounded-full ${node.tone} shadow-[0_0_12px_currentColor]`} />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{node.name}</p>
                  <p className="truncate text-[11px] text-slate-400">{node.role}</p>
                  <p className="font-mono text-[10px] text-cyan-300">{node.coords}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== SECTION A: ABOUT LOGITRACK & QUICK TRACKER ==================== */}
      <section id="about" className="lt-grid-backdrop border-t border-slate-800/80 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-6">
              <span className="lt-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-cyan-300">
                <Globe2 className="h-3.5 w-3.5" /> About LogiTrack
              </span>
              <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Engineered for Smarter, Transparent Delivery Operations
              </h2>
              <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                LogiTrack unifies order booking, fleet dispatch, predictive delay detection, and
                customer visibility so logistics teams can move from reactive firefighting to
                proactive, data-guided execution.
              </p>

              <ul className="space-y-3 pt-2 text-sm text-slate-200">
                {[
                  'Intelligent delivery management across quote, booking, dispatch, and doorstep proof.',
                  'Better shipment visibility with interactive maps, route polylines, and milestone timelines.',
                  'AI-assisted decision-making powered by Scikit-learn ETA and delay-risk models.',
                  'Efficient driver and vehicle assignment with capacity validation and 2-Opt routing.',
                  'Improved delivery coordination linking Admin, Manager, Driver, and Customer workflows.',
                ].map((point) => (
                  <li key={point} className="lt-about-point flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                    <span className="text-xs text-slate-300 sm:text-sm">{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Public Quick Tracking + Portal Access */}
            <div className="lt-perspective lg:col-span-6">
              <Tilt3DCard maxTilt={5} className="lt-glass-panel lt-glow-border space-y-6 rounded-3xl p-6 sm:p-8">
                <div>
                  <h3 className="text-lg font-extrabold text-white">
                    Track an Existing Parcel Instantly
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    Have a LogiTrack airwaybill or tracking number (e.g.,{' '}
                    <code className="text-cyan-300">LT100312</code>)? Jump straight to public
                    milestone tracking.
                  </p>
                  <form onSubmit={handleQuickTrackSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={quickTrackCode}
                        onChange={(e) => setQuickTrackCode(e.target.value)}
                        placeholder="Enter tracking code (e.g., LT100312)"
                        aria-label="Tracking number"
                        className="lt-input-dark pl-10 font-mono text-xs uppercase"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl bg-cyan-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-cyan-400"
                    >
                      Track Shipment
                    </button>
                  </form>
                </div>

                <div className="border-t border-slate-800 pt-6">
                  <h4 className="text-sm font-bold text-white">Ready to Access Your Portal?</h4>
                  <p className="mt-1 text-xs text-slate-400">
                    Sign in with your role credentials or register a new Customer account verified
                    via Gmail OTP.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Link
                      to="/register"
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2.5 text-xs font-extrabold text-white shadow-[0_0_20px_rgba(56,189,248,0.35)] transition hover:brightness-110"
                    >
                      Create Customer Account <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-slate-900 px-5 py-2.5 text-xs font-bold text-slate-100 transition hover:border-cyan-300"
                    >
                      Sign In to Existing Account
                    </Link>
                  </div>
                </div>
              </Tilt3DCard>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION F: CINEMATIC 3D CALL TO ACTION ==================== */}
      <section id="cta" className="relative overflow-hidden border-t border-cyan-400/20 bg-[#040c1d] py-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto h-72 w-3/4 -translate-y-1/2 rounded-full bg-gradient-to-r from-blue-600/25 via-cyan-500/20 to-indigo-600/25 blur-[110px]"
        />
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="lt-cta-box lt-glass-panel lt-glow-border relative overflow-hidden rounded-3xl p-8 text-center sm:p-14">
            <div className="lt-glass-pill mx-auto inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" /> Start Shipping &amp; Predicting Risk
            </div>
            <h2 className="mt-5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Ready to Make Your Logistics Smarter?
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-300 sm:text-base">
              Launch your Customer workspace verified by Gmail OTP or sign in as Admin, Manager, or
              Driver to experience interactive fleet orchestration and predictive delivery analytics.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                to="/register"
                className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400 px-8 py-3.5 text-sm font-extrabold text-white shadow-[0_0_32px_rgba(56,189,248,0.5)] transition hover:scale-[1.03] hover:brightness-110"
              >
                <Rocket className="h-4 w-4" />
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                to="/login"
                className="lt-glass-pill inline-flex items-center gap-2 rounded-full px-8 py-3.5 text-sm font-bold text-white transition hover:scale-[1.03] hover:border-cyan-300/60"
              >
                <Lock className="h-4 w-4 text-cyan-300" />
                <span>Login</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION G: CONTACT & MODERN FOOTER ==================== */}
      <footer id="contact" className="border-t border-cyan-400/15 bg-[#030813] pt-16 pb-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 pb-12 sm:grid-cols-2 lg:grid-cols-12">
            {/* Brand & Summary */}
            <div className="lt-footer-col space-y-4 lg:col-span-4">
              <LogiTrackLogo />
              <p className="max-w-sm text-xs leading-relaxed text-slate-400">
                AI-Powered Logistics and Delivery Management System uniting real-time shipment
                visibility, smart India PIN geolocation, predictive delay analytics, and secure
                digital payments.
              </p>
            </div>

            {/* Platform Navigation */}
            <div className="lt-footer-col space-y-2.5 text-xs lg:col-span-2">
              <p className="font-bold uppercase tracking-wider text-slate-200">Platform</p>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <a
                    href="#about"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('about');
                    }}
                    className="transition hover:text-cyan-300"
                  >
                    About Us
                  </a>
                </li>
                <li>
                  <a
                    href="#features"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('features');
                    }}
                    className="transition hover:text-cyan-300"
                  >
                    Features
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('how-it-works');
                    }}
                    className="transition hover:text-cyan-300"
                  >
                    How It Works
                  </a>
                </li>
                <li>
                  <Link to="/track" className="transition hover:text-cyan-300">
                    Public Parcel Tracking
                  </Link>
                </li>
              </ul>
            </div>

            {/* Portal & Legal Links */}
            <div className="lt-footer-col space-y-2.5 text-xs lg:col-span-3">
              <p className="font-bold uppercase tracking-wider text-slate-200">
                Account &amp; Governance
              </p>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <Link to="/login" className="font-semibold text-cyan-300 hover:underline">
                    Login to Portal
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="font-semibold text-cyan-300 hover:underline">
                    Register Customer Account
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModalKey('privacy')}
                    className="transition hover:text-cyan-300"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModalKey('terms')}
                    className="transition hover:text-cyan-300"
                  >
                    Terms and Conditions
                  </button>
                </li>
              </ul>
            </div>

            {/* Contact Information */}
            <div className="lt-footer-col space-y-2.5 text-xs lg:col-span-3">
              <p className="font-bold uppercase tracking-wider text-slate-200">
                Contact Information
              </p>
              <ul className="space-y-2.5 text-slate-400">
                <li className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-cyan-400" />
                  <span>operations@logitrack-platform.in</span>
                </li>
                <li className="flex items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0 text-cyan-400" />
                  <span>+91 80 4120 8800 (Operations Desk)</span>
                </li>
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                  <span>Bengaluru • New Delhi • Mumbai Logistics Tech Corridors, India</span>
                </li>
                <li className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-cyan-400" />
                  <span>24×7 Automated Dispatch &amp; Tracking</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-800/80 pt-6 text-xs text-slate-500 sm:flex-row">
            <p>© {new Date().getFullYear()} LogiTrack – AI-Powered Logistics &amp; Delivery Management System.</p>
            <div className="flex items-center gap-4">
              <Link to="/login" className="hover:text-cyan-300">
                Login
              </Link>
              <Link to="/register" className="hover:text-cyan-300">
                Register
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Accessible Privacy Policy / Terms Modal */}
      <AnimatePresence>
        {legalModalKey && LEGAL_CONTENT[legalModalKey] && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="lt-legal-modal-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
              className="lt-glass-panel w-full max-w-lg rounded-2xl p-6 text-xs"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 id="lt-legal-modal-title" className="text-base font-extrabold text-white">
                  {LEGAL_CONTENT[legalModalKey].title}
                </h3>
                <button
                  type="button"
                  onClick={() => setLegalModalKey(null)}
                  aria-label="Close modal"
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ul className="mt-4 space-y-3 text-slate-300">
                {LEGAL_CONTENT[legalModalKey].points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2 leading-relaxed">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={() => setLegalModalKey(null)}
                  className="rounded-xl bg-cyan-500 px-4 py-2 font-bold text-slate-950 hover:bg-cyan-400"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
