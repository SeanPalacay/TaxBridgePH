import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, ShieldCheck, Zap, FileText, ArrowRight, BarChart3, Clock, Bell } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      {/* Navigation */}
      <header className="px-6 h-16 flex items-center justify-between border-b bg-white/80 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-2 font-bold text-xl text-blue-600">
          <ShieldCheck className="h-6 w-6" />
          <span>TaxBridge PH</span>
        </div>
        <nav className="hidden md:flex gap-6 text-sm font-medium text-gray-600">
          <Link href="#features" className="hover:text-blue-600 transition-colors">Features</Link>
          <Link href="#compliance" className="hover:text-blue-600 transition-colors">Compliance</Link>
          <Link href="#pricing" className="hover:text-blue-600 transition-colors">Pricing</Link>
        </nav>
        <div className="flex items-center gap-4">
          <Link href="/dashboard">
            <Button variant="ghost">Log in</Button>
          </Link>
          <Link href="/dashboard">
            <Button>Get Started</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="py-20 md:py-32 px-6 bg-gradient-to-b from-blue-50 to-white">
          <div className="container mx-auto max-w-5xl text-center space-y-8">
            <Badge variant="secondary" className="bg-blue-100 text-blue-700 px-4 py-1 mb-4 rounded-full text-sm">
              BIR EIS Certified Middleware
            </Badge>
            <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-gray-900 leading-tight">
              Seamless BIR Compliance <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
                for Modern Enterprises
              </span>
            </h1>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto leading-relaxed">
              Bridge your legacy ERPs with the BIR Electronic Invoicing System. 
              Secure, real-time, and compliant transmission without the headache.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-4 pt-4">
              <Link href="/dashboard">
                <Button size="lg" className="h-12 px-8 text-lg gap-2 rounded-full shadow-lg shadow-blue-500/20">
                  Start Compliance Now <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="#demo">
                <Button size="lg" variant="outline" className="h-12 px-8 text-lg rounded-full">
                  Book a Demo
                </Button>
              </Link>
            </div>
            
            {/* Dashboard Preview */}
            <div className="mt-16 rounded-xl overflow-hidden shadow-2xl border border-gray-200 bg-white mx-auto max-w-4xl transform rotate-x-12 perspective-1000">
              <div className="bg-gray-50 border-b p-2 flex gap-2">
                <div className="h-3 w-3 rounded-full bg-red-400"></div>
                <div className="h-3 w-3 rounded-full bg-yellow-400"></div>
                <div className="h-3 w-3 rounded-full bg-green-400"></div>
              </div>
              <div className="p-4 bg-gray-100">
                <div className="grid grid-cols-4 gap-4 mb-4">
                  <div className="h-24 bg-white rounded-lg shadow-sm p-4 flex flex-col justify-between">
                    <div className="h-8 w-8 bg-blue-100 rounded-full flex items-center justify-center text-blue-600"><FileText size={16}/></div>
                    <div className="h-2 w-12 bg-gray-200 rounded"></div>
                  </div>
                  <div className="h-24 bg-white rounded-lg shadow-sm p-4 flex flex-col justify-between">
                    <div className="h-8 w-8 bg-yellow-100 rounded-full flex items-center justify-center text-yellow-600"><Clock size={16}/></div>
                    <div className="h-2 w-12 bg-gray-200 rounded"></div>
                  </div>
                  <div className="h-24 bg-white rounded-lg shadow-sm p-4 flex flex-col justify-between">
                    <div className="h-8 w-8 bg-red-100 rounded-full flex items-center justify-center text-red-600"><Bell size={16}/></div>
                    <div className="h-2 w-12 bg-gray-200 rounded"></div>
                  </div>
                  <div className="h-24 bg-white rounded-lg shadow-sm p-4 flex flex-col justify-between">
                    <div className="h-8 w-8 bg-green-100 rounded-full flex items-center justify-center text-green-600"><BarChart3 size={16}/></div>
                    <div className="h-2 w-12 bg-gray-200 rounded"></div>
                  </div>
                </div>
                <div className="h-64 bg-white rounded-lg shadow-sm border border-gray-100 flex items-center justify-center text-gray-300">
                  Compliance Dashboard Preview
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section id="features" className="py-20 px-6 bg-white">
          <div className="container mx-auto max-w-6xl">
            <div className="text-center mb-16 space-y-4">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900">
                Everything you need for BIR EIS
              </h2>
              <p className="text-lg text-gray-600 max-w-2xl mx-auto">
                Built for developers and finance teams. We handle the cryptography, 
                validation, and transmission so you don't have to.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              <FeatureCard 
                icon={Zap}
                title="Real-time Transmission"
                description="Direct integration with BIR EIS API. Get validation responses in milliseconds, not days."
              />
              <FeatureCard 
                icon={ShieldCheck}
                title="Cryptographic Security"
                description="Automatic JWS signing using RS256. All payloads are encrypted and secured before transmission."
              />
              <FeatureCard 
                icon={FileText}
                title="Smart Validation"
                description="Pre-flight checks catch errors before they reach BIR. Zero rejected invoices due to schema issues."
              />
            </div>
          </div>
        </section>

        {/* Trust Section */}
        <section className="py-20 px-6 bg-gray-50 border-y">
          <div className="container mx-auto max-w-4xl text-center space-y-8">
            <h2 className="text-3xl font-bold">Trusted by Philippine Enterprises</h2>
            <div className="flex flex-wrap justify-center gap-8 opacity-60 grayscale">
              {/* Placeholder Logos */}
              <div className="h-12 w-32 bg-gray-300 rounded"></div>
              <div className="h-12 w-32 bg-gray-300 rounded"></div>
              <div className="h-12 w-32 bg-gray-300 rounded"></div>
              <div className="h-12 w-32 bg-gray-300 rounded"></div>
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="py-20 px-6">
          <div className="container mx-auto max-w-4xl">
            <div className="bg-blue-600 rounded-2xl p-8 md:p-16 text-center text-white space-y-6 shadow-xl">
              <h2 className="text-3xl md:text-4xl font-bold">Ready to automate your compliance?</h2>
              <p className="text-blue-100 text-lg max-w-xl mx-auto">
                Join hundreds of businesses ensuring 100% timely transmission with TaxBridge PH.
              </p>
              <div className="pt-4">
                <Link href="/dashboard">
                  <Button size="lg" variant="secondary" className="h-14 px-8 text-lg font-semibold text-blue-700">
                    Get Started for Free
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-gray-900 text-gray-400 py-12 px-6">
        <div className="container mx-auto max-w-6xl grid md:grid-cols-4 gap-8 text-sm">
          <div className="space-y-4">
            <div className="flex items-center gap-2 font-bold text-white text-xl">
              <ShieldCheck className="h-6 w-6" />
              <span>TaxBridge PH</span>
            </div>
            <p>Making tax compliance simple, secure, and developer-friendly.</p>
          </div>
          <div>
            <h3 className="font-semibold text-white mb-4">Product</h3>
            <ul className="space-y-2">
              <li><a href="#" className="hover:text-white">Features</a></li>
              <li><a href="#" className="hover:text-white">API Docs</a></li>
              <li><a href="#" className="hover:text-white">Pricing</a></li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-white mb-4">Resources</h3>
            <ul className="space-y-2">
              <li><a href="#" className="hover:text-white">BIR EIS Guide</a></li>
              <li><a href="#" className="hover:text-white">Documentation</a></li>
              <li><a href="#" className="hover:text-white">Status</a></li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-white mb-4">Legal</h3>
            <ul className="space-y-2">
              <li><a href="#" className="hover:text-white">Privacy Policy</a></li>
              <li><a href="#" className="hover:text-white">Terms of Service</a></li>
            </ul>
          </div>
        </div>
        <div className="container mx-auto max-w-6xl mt-12 pt-8 border-t border-gray-800 text-center">
          <p>© 2025 TaxBridge PH. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({ icon: Icon, title, description }: { icon: any, title: string, description: string }) {
  return (
    <Card className="border-none shadow-lg hover:shadow-xl transition-shadow">
      <CardHeader>
        <div className="h-12 w-12 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600 mb-4">
          <Icon size={24} />
        </div>
        <CardTitle className="text-xl">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-gray-600 leading-relaxed">
          {description}
        </p>
      </CardContent>
    </Card>
  );
}
