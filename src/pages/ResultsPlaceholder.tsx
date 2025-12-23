import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const ResultsPlaceholder = () => {
  return (
    <div className="min-h-screen p-6 bg-gradient-light">
      <div className="container mx-auto max-w-3xl">
        <Card className="p-6">
          <h1 className="text-2xl font-bold mb-2">Results (temporary placeholder)</h1>
          <p className="text-sm text-muted-foreground">The detailed Results page was temporarily disabled to fix a build error. Backend is running at <code>http://localhost:8082</code>.</p>
          <div className="mt-4">
            <Link to="/">
              <Button variant="outline">Back to Home</Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default ResultsPlaceholder;
