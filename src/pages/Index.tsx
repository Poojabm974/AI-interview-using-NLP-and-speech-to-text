import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Bot, Shield, TrendingUp, Mic, Video, FileText } from "lucide-react";
import { Link } from "react-router-dom";

const Index = () => {
  return (
    <div className="min-h-screen bg-gradient-light">
      {/* Hero Section */}
      <section className="container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto text-center animate-fade-in">
          <div className="mb-8 inline-block">
            <Bot className="w-20 h-20 text-primary mx-auto animate-float" />
          </div>
          <h1 className="text-5xl md:text-6xl font-bold text-primary-dark mb-6">
            AI Interview System
          </h1>
          <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            Experience realistic technical interviews powered by advanced AI. 
            Get evaluated, monitored, and receive comprehensive feedback instantly.
          </p>
          <div className="flex gap-4 justify-center">
            <Link to="/auth">
              <Button size="lg" className="bg-gradient-primary shadow-medium hover:shadow-large transition-all">
                Get Started
              </Button>
            </Link>
            <Link to="/auth?mode=admin">
              <Button size="lg" variant="outline">
                Admin Login
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="container mx-auto px-4 py-20">
        <h2 className="text-3xl font-bold text-center text-primary-dark mb-12">
          Platform Features
        </h2>
        <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
          <Card className="p-6 shadow-medium hover:shadow-large transition-all animate-slide-in">
            <Mic className="w-12 h-12 text-primary mb-4" />
            <h3 className="text-xl font-semibold text-card-foreground mb-3">
              Voice-Based Interviews
            </h3>
            <p className="text-muted-foreground">
              Answer questions naturally using your voice. Our AI converts speech to text in real-time.
            </p>
          </Card>

          <Card className="p-6 shadow-medium hover:shadow-large transition-all animate-slide-in" style={{ animationDelay: "0.1s" }}>
            <Video className="w-12 h-12 text-primary mb-4" />
            <h3 className="text-xl font-semibold text-card-foreground mb-3">
              AI Proctoring
            </h3>
            <p className="text-muted-foreground">
              Advanced monitoring detects multiple faces, tab switching, and ensures interview integrity.
            </p>
          </Card>

          <Card className="p-6 shadow-medium hover:shadow-large transition-all animate-slide-in" style={{ animationDelay: "0.2s" }}>
            <FileText className="w-12 h-12 text-primary mb-4" />
            <h3 className="text-xl font-semibold text-card-foreground mb-3">
              Detailed Reports
            </h3>
            <p className="text-muted-foreground">
              Receive comprehensive feedback with scores, skill breakdown, and improvement suggestions.
            </p>
          </Card>

          <Card className="p-6 shadow-medium hover:shadow-large transition-all animate-slide-in" style={{ animationDelay: "0.3s" }}>
            <Shield className="w-12 h-12 text-primary mb-4" />
            <h3 className="text-xl font-semibold text-card-foreground mb-3">
              Secure & Private
            </h3>
            <p className="text-muted-foreground">
              Your data is encrypted and secure. Full compliance with privacy standards.
            </p>
          </Card>

          <Card className="p-6 shadow-medium hover:shadow-large transition-all animate-slide-in" style={{ animationDelay: "0.4s" }}>
            <Bot className="w-12 h-12 text-primary mb-4" />
            <h3 className="text-xl font-semibold text-card-foreground mb-3">
              AI Interviewer
            </h3>
            <p className="text-muted-foreground">
              Interactive AI asks role-specific questions and evaluates your responses intelligently.
            </p>
          </Card>

          <Card className="p-6 shadow-medium hover:shadow-large transition-all animate-slide-in" style={{ animationDelay: "0.5s" }}>
            <TrendingUp className="w-12 h-12 text-primary mb-4" />
            <h3 className="text-xl font-semibold text-card-foreground mb-3">
              Analytics Dashboard
            </h3>
            <p className="text-muted-foreground">
              Track progress, view past interviews, and analyze performance trends over time.
            </p>
          </Card>
        </div>
      </section>

      {/* CTA Section */}
      <section className="container mx-auto px-4 py-20">
        <Card className="max-w-3xl mx-auto p-12 text-center bg-gradient-primary shadow-large">
          <h2 className="text-3xl font-bold text-white mb-4">
            Ready to Experience AI Interviews?
          </h2>
          <p className="text-white/90 mb-8 text-lg">
            Join thousands of candidates preparing for their dream roles with our AI-powered platform.
          </p>
          <Link to="/auth">
            <Button size="lg" variant="secondary" className="shadow-medium">
              Start Your Interview
            </Button>
          </Link>
        </Card>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8 mt-20">
        <div className="container mx-auto px-4 text-center text-muted-foreground">
          <p>© 2025 AI Interview System. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
