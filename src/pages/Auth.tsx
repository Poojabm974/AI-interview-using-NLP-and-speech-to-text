import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Bot, ArrowLeft } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { roles as roleOptions, RoleKey } from "@/lib/questionBank";

const Auth = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState<RoleKey>(roleOptions[0]);
  const [searchParams] = useSearchParams();
  const [selectedCollege, setSelectedCollege] = useState<string>("RV College of Engineering");
  const isAdmin = (searchParams.get("mode") || "").toLowerCase() === "admin";

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    
    // Simulate login
    setTimeout(() => {
      try {
        const emailEl = document.getElementById("login-email") as HTMLInputElement | null;
        const email = (emailEl?.value || "").trim();
        if (email) {
          sessionStorage.setItem("candidateName", email);
          localStorage.setItem("candidateName", email);
        }
      } catch {}
      toast({
        title: "Login Successful",
        description: "Redirecting to your dashboard...",
      });
      setIsLoading(false);
      if (isAdmin) {
        navigate("/admin");
      } else {
        navigate("/interview", { state: { role: selectedRole } });
      }
    }, 1500);
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    
    // Simulate registration
    setTimeout(() => {
      try {
        const nameEl = document.getElementById("register-name") as HTMLInputElement | null;
        const fullName = (nameEl?.value || "").trim();
        if (fullName) {
          sessionStorage.setItem("candidateName", fullName);
          localStorage.setItem("candidateName", fullName);
        }
        if (selectedCollege) {
          sessionStorage.setItem("collegeName", selectedCollege);
          localStorage.setItem("collegeName", selectedCollege);
        }
      } catch {}
      toast({
        title: "Registration Successful",
        description: "Your account has been created. You can now log in.",
      });
      setIsLoading(false);
    }, 1500);
  };

  return (
    <div className="min-h-screen bg-gradient-light flex items-center justify-center p-4">
      <div className="w-full max-w-md animate-fade-in">
        <Link to="/" className="inline-flex items-center text-primary hover:text-primary-dark mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Home
        </Link>

        <Card className="p-8 shadow-large">
          <div className="text-center mb-8">
            <Bot className="w-16 h-16 text-primary mx-auto mb-4 animate-float" />
            <h1 className="text-3xl font-bold text-primary-dark">{isAdmin ? "Admin Login" : "Welcome"}</h1>
            <p className="text-muted-foreground mt-2">{isAdmin ? "Access the admin dashboard" : "Access your AI interview platform"}</p>
          </div>

          <Tabs defaultValue="login" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="login">Login</TabsTrigger>
              {!isAdmin && <TabsTrigger value="register">Register</TabsTrigger>}
            </TabsList>

            <TabsContent value="login">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="your.email@example.com"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Password</Label>
                  <Input
                    id="login-password"
                    type="password"
                    placeholder="••••••••"
                    required
                  />
                </div>
                {!isAdmin && (
                  <div className="space-y-2">
                    <Label>Select Role</Label>
                    <Select value={selectedRole} onValueChange={(v) => setSelectedRole(v as RoleKey)}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a role" />
                      </SelectTrigger>
                      <SelectContent>
                        {roleOptions.map((role) => (
                          <SelectItem key={role} value={role}>
                            {role}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? "Logging in..." : "Login"}
                </Button>
              </form>
            </TabsContent>

            {!isAdmin && (
              <TabsContent value="register">
                <form onSubmit={handleRegister} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="register-name">Full Name</Label>
                    <Input
                      id="register-name"
                      type="text"
                      placeholder="John Doe"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-email">Email</Label>
                    <Input
                      id="register-email"
                      type="email"
                      placeholder="your.email@example.com"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-college">College Name</Label>
                    <Select value={selectedCollege} onValueChange={(v) => setSelectedCollege(v)}>
                      <SelectTrigger id="register-college">
                        <SelectValue placeholder="Select your college" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="RV College of Engineering">RV College of Engineering</SelectItem>
                        <SelectItem value="BMS College of Engineering">BMS College of Engineering</SelectItem>
                        <SelectItem value="PES University">PES University</SelectItem>
                        <SelectItem value="MS Ramaiah Institute of Technology">MS Ramaiah Institute of Technology</SelectItem>
                        <SelectItem value="Bangalore Institute of Technology">Bangalore Institute of Technology</SelectItem>
                        <SelectItem value="BMS Institute of Technology and Management">BMS Institute of Technology and Management</SelectItem>
                        <SelectItem value="Dayananda Sagar College of Engineering">Dayananda Sagar College of Engineering</SelectItem>
                        <SelectItem value="New Horizon College of Engineering">New Horizon College of Engineering</SelectItem>
                        <SelectItem value="Christ (Deemed to be University)">Christ (Deemed to be University)</SelectItem>
                        <SelectItem value="Jain (Deemed-to-be University)">Jain (Deemed-to-be University)</SelectItem>
                        <SelectItem value="Alliance University">Alliance University</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-password">Password</Label>
                    <Input
                      id="register-password"
                      type="password"
                      placeholder="••••••••"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="register-role">Select Your Role</Label>
                    <Select required value={selectedRole} onValueChange={(v) => setSelectedRole(v as RoleKey)}>
                      <SelectTrigger id="register-role">
                        <SelectValue placeholder="Choose a role" />
                      </SelectTrigger>
                      <SelectContent>
                        {roleOptions.map((role) => (
                          <SelectItem key={role} value={role}>
                            {role}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading ? "Creating Account..." : "Register"}
                  </Button>
                </form>
              </TabsContent>
            )}
          </Tabs>
        </Card>
      </div>
    </div>
  );
};

export default Auth;
