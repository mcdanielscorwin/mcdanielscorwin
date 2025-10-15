'use client'

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, Phone, MapPin, Globe, CheckCircle, MessageCircle, Search, Shield, Heart, Users, PhoneCall, Send } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

export default function VeteranSupportHub() {
  const [currentPage, setCurrentPage] = useState('landing'); // landing, signup, login, dashboard
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Auth form state
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });

  // Resource search state
  const [searchFilters, setSearchFilters] = useState({
    q: '',
    state: '',
    zip: '',
    category: 'all'
  });
  const [resources, setResources] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Crisis resources search state
  const [crisisFilters, setCrisisFilters] = useState({
    city: '',
    state: ''
  });
  const [crisisResources, setCrisisResources] = useState([]);
  const [crisisSearchLoading, setCrisisSearchLoading] = useState(false);

  // Location-based resources
  const [nearbyResources, setNearbyResources] = useState([]);
  const [userLocation, setUserLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);

  // Buddy volunteer form
  const [showBuddyForm, setShowBuddyForm] = useState(false);
  const [buddyForm, setBuddyForm] = useState({
    mos: '',
    howCanHelp: '',
    whyVolunteer: '',
    availability: ''
  });
  const [buddyFormLoading, setBuddyFormLoading] = useState(false);

  // Chat state
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Check for existing token on load
  useEffect(() => {
    const token = localStorage.getItem('vsh_token');
    if (token) {
      fetchCurrentUser(token);
    }
  }, []);

  // Get user location and fetch nearby resources when logged in
  useEffect(() => {
    if (user && currentPage === 'dashboard') {
      getUserLocationAndResources();
    }
  }, [user, currentPage]);

  const getUserLocationAndResources = async () => {
    if (!navigator.geolocation) {
      console.log('Geolocation not supported');
      return;
    }

    setLocationLoading(true);
    
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        setUserLocation({ latitude, longitude });

        // Fetch nearby resources using reverse geocoding approximation
        try {
          // For now, fetch general resources - in production you'd use reverse geocoding API
          const response = await fetch('/api/resources/search?limit=10');
          const data = await response.json();
          
          if (data.success && data.data.length > 0) {
            // Calculate distances and sort
            const resourcesWithDistance = data.data.map(r => {
              if (r.latitude && r.longitude) {
                const distance = calculateDistanceClient(
                  latitude,
                  longitude,
                  r.latitude,
                  r.longitude
                );
                return { ...r, distance };
              }
              return { ...r, distance: 9999 };
            });

            // Sort by distance and take top 5
            const nearest = resourcesWithDistance
              .sort((a, b) => a.distance - b.distance)
              .slice(0, 5);
            
            setNearbyResources(nearest);
          }
        } catch (error) {
          console.error('Failed to fetch nearby resources:', error);
        } finally {
          setLocationLoading(false);
        }
      },
      (error) => {
        console.error('Geolocation error:', error);
        setLocationLoading(false);
      },
      { timeout: 10000 }
    );
  };

  // Calculate distance between two coordinates (Haversine formula)
  const calculateDistanceClient = (lat1, lon1, lat2, lon2) => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const handleBuddyVolunteerSubmit = async (e) => {
    e.preventDefault();
    setBuddyFormLoading(true);

    try {
      const token = localStorage.getItem('vsh_token');
      const response = await fetch('/api/buddy/volunteer', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(buddyForm)
      });
      const data = await response.json();

      if (data.success) {
        alert('✅ Thank you for volunteering! Your application has been submitted. We\'ll match you with a veteran soon.');
        setShowBuddyForm(false);
        setBuddyForm({ mos: '', howCanHelp: '', whyVolunteer: '', availability: '' });
      } else {
        alert('Error: ' + data.error);
      }
    } catch (err) {
      alert('Failed to submit application');
    } finally {
      setBuddyFormLoading(false);
    }
  };

  const fetchCurrentUser = async (token) => {
    try {
      const response = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (data.success) {
        setUser(data.data);
        setCurrentPage('dashboard');
      } else {
        localStorage.removeItem('vsh_token');
      }
    } catch (err) {
      localStorage.removeItem('vsh_token');
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authForm)
      });
      const data = await response.json();

      if (data.success) {
        localStorage.setItem('vsh_token', data.data.token);
        setUser(data.data.user);
        setCurrentPage('dashboard');
      } else {
        setError(data.error);
      }
    } catch (err) {
      setError('Signup failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authForm.email, password: authForm.password })
      });
      const data = await response.json();

      if (data.success) {
        localStorage.setItem('vsh_token', data.data.token);
        setUser(data.data.user);
        setCurrentPage('dashboard');
      } else {
        setError(data.error);
      }
    } catch (err) {
      setError('Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('vsh_token');
    setUser(null);
    setCurrentPage('landing');
  };

  const handleSearch = async () => {
    setSearchLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchFilters.q) params.append('q', searchFilters.q);
      if (searchFilters.state) params.append('state', searchFilters.state);
      if (searchFilters.zip) params.append('zip', searchFilters.zip);
      if (searchFilters.category !== 'all') params.append('category', searchFilters.category);

      console.log('Resource search params:', params.toString());
      const response = await fetch(`/api/resources/search?${params.toString()}`);
      const data = await response.json();
      console.log('Resource search results:', data);

      if (data.success) {
        setResources(data.data);
        console.log('Resources set:', data.data.length, 'items');
      }
    } catch (err) {
      console.error('Search failed:', err);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleCrisisSearch = async () => {
    setCrisisSearchLoading(true);
    try {
      const params = new URLSearchParams();
      if (crisisFilters.city) params.append('q', crisisFilters.city);
      if (crisisFilters.state) params.append('state', crisisFilters.state);
      params.append('category', 'mental_health');

      console.log('Crisis search params:', params.toString());
      const response = await fetch(`/api/resources/search?${params.toString()}`);
      const data = await response.json();
      console.log('Crisis search results:', data);

      if (data.success) {
        setCrisisResources(data.data);
        console.log('Crisis resources set:', data.data.length, 'items');
      }
    } catch (err) {
      console.error('Crisis search failed:', err);
    } finally {
      setCrisisSearchLoading(false);
    }
  };

  const handleChatSend = async () => {
    if (!chatInput.trim()) return;

    const userMessage = { role: 'user', content: chatInput };
    setMessages(prev => [...prev, userMessage]);
    setChatInput('');
    setChatLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: chatInput, conversationHistory: messages })
      });
      const data = await response.json();

      if (data.success) {
        const aiMessage = { 
          role: 'assistant', 
          content: data.data.message,
          resources: data.data.resources || [],
          isCrisis: data.data.isCrisis
        };
        setMessages(prev => [...prev, aiMessage]);
      }
    } catch (err) {
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: 'Sorry, I encountered an error. Please try again.' 
      }]);
    } finally {
      setChatLoading(false);
    }
  };

  // ====== LANDING PAGE ======
  if (currentPage === 'landing') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900">
        {/* Hero Section */}
        <div className="container mx-auto px-4 py-16">
          <div className="text-center mb-12">
            <div className="flex items-center justify-center gap-3 mb-6">
              <Shield className="h-12 w-12 text-amber-500" />
              <h1 className="text-5xl font-bold text-white">Veteran Support Hub</h1>
            </div>
            <p className="text-xl text-slate-300 max-w-2xl mx-auto mb-8">
              Real help for veterans. No VA bureaucracy. Just fast, reliable access to housing, food, legal aid, mental health support, and job opportunities.
            </p>
            <div className="flex gap-4 justify-center">
              <Button size="lg" className="bg-amber-600 hover:bg-amber-700 text-white font-semibold" onClick={() => setCurrentPage('signup')}>
                Get Started Free
              </Button>
              <Button size="lg" className="bg-slate-700 hover:bg-slate-600 text-white font-semibold border-2 border-amber-500" onClick={() => setCurrentPage('login')}>
                Sign In
              </Button>
            </div>
          </div>

          {/* Features Grid */}
          <div className="grid md:grid-cols-3 gap-6 mt-16">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <Search className="h-8 w-8 text-blue-400 mb-2" />
                <CardTitle className="text-white">Resource Finder</CardTitle>
                <CardDescription className="text-slate-400">
                  Search 1000+ verified non-VA resources by state, ZIP, and category
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <MessageCircle className="h-8 w-8 text-green-400 mb-2" />
                <CardTitle className="text-white">AI Navigator</CardTitle>
                <CardDescription className="text-slate-400">
                  Chat with our AI assistant to find exactly what you need, instantly
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <Heart className="h-8 w-8 text-red-400 mb-2" />
                <CardTitle className="text-white">Crisis Support</CardTitle>
                <CardDescription className="text-slate-400">
                  24/7 access to 988 Veterans Crisis Line and peer buddy system
                </CardDescription>
              </CardHeader>
            </Card>
          </div>

          {/* Quick Stats */}
          <div className="mt-16 text-center">
            <div className="grid grid-cols-3 gap-8 max-w-2xl mx-auto">
              <div>
                <div className="text-4xl font-bold text-amber-500">100+</div>
                <div className="text-slate-400 mt-2">Non-VA Resources</div>
              </div>
              <div>
                <div className="text-4xl font-bold text-amber-500">All 50</div>
                <div className="text-slate-400 mt-2">States Covered</div>
              </div>
              <div>
                <div className="text-4xl font-bold text-amber-500">24/7</div>
                <div className="text-slate-400 mt-2">AI Support</div>
              </div>
            </div>
          </div>

          {/* Disclaimer */}
          <div className="mt-16 text-center">
            <Alert className="max-w-2xl mx-auto bg-slate-800 border-slate-700">
              <AlertCircle className="h-4 w-4 text-amber-500" />
              <AlertDescription className="text-slate-300">
                Veteran Support Hub is <strong>not affiliated</strong> with the U.S. Department of Veterans Affairs.
              </AlertDescription>
            </Alert>
          </div>
        </div>
      </div>
    );
  }

  // ====== SIGNUP PAGE ======
  if (currentPage === 'signup') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800 flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-slate-800 border-slate-700">
          <CardHeader>
            <div className="flex items-center gap-2 mb-2">
              <Shield className="h-6 w-6 text-amber-500" />
              <CardTitle className="text-white">Create Your Account</CardTitle>
            </div>
            <CardDescription className="text-slate-400">Join thousands of veterans finding real help</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSignup} className="space-y-4">
              <div>
                <Label htmlFor="name" className="text-slate-300">Full Name</Label>
                <Input
                  id="name"
                  placeholder="John Doe"
                  value={authForm.name}
                  onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                  className="bg-slate-700 border-slate-600 text-white"
                  required
                />
              </div>
              <div>
                <Label htmlFor="email" className="text-slate-300">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="veteran@email.com"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  className="bg-slate-700 border-slate-600 text-white"
                  required
                />
              </div>
              <div>
                <Label htmlFor="password" className="text-slate-300">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="bg-slate-700 border-slate-600 text-white"
                  required
                />
              </div>
              {error && (
                <Alert className="bg-red-900 border-red-700">
                  <AlertDescription className="text-red-200">{error}</AlertDescription>
                </Alert>
              )}
              <Button type="submit" className="w-full bg-amber-600 hover:bg-amber-700" disabled={loading}>
                {loading ? 'Creating Account...' : 'Sign Up'}
              </Button>
              <Button type="button" variant="ghost" className="w-full text-slate-400" onClick={() => setCurrentPage('login')}>
                Already have an account? Sign In
              </Button>
              <Button type="button" variant="ghost" className="w-full text-slate-400" onClick={() => setCurrentPage('landing')}>
                ← Back to Home
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ====== LOGIN PAGE ======
  if (currentPage === 'login') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800 flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-slate-800 border-slate-700">
          <CardHeader>
            <div className="flex items-center gap-2 mb-2">
              <Shield className="h-6 w-6 text-amber-500" />
              <CardTitle className="text-white">Welcome Back</CardTitle>
            </div>
            <CardDescription className="text-slate-400">Sign in to access your resources</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <Label htmlFor="email" className="text-slate-300">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="veteran@email.com"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  className="bg-slate-700 border-slate-600 text-white"
                  required
                />
              </div>
              <div>
                <Label htmlFor="password" className="text-slate-300">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="bg-slate-700 border-slate-600 text-white"
                  required
                />
              </div>
              {error && (
                <Alert className="bg-red-900 border-red-700">
                  <AlertDescription className="text-red-200">{error}</AlertDescription>
                </Alert>
              )}
              <Button type="submit" className="w-full bg-amber-600 hover:bg-amber-700" disabled={loading}>
                {loading ? 'Signing In...' : 'Sign In'}
              </Button>
              <Button type="button" variant="ghost" className="w-full text-slate-400" onClick={() => setCurrentPage('signup')}>
                Don't have an account? Sign Up
              </Button>
              <Button type="button" variant="ghost" className="w-full text-slate-400" onClick={() => setCurrentPage('landing')}>
                ← Back to Home
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ====== DASHBOARD (MAIN APP) ======
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800">
      {/* Header */}
      <div className="bg-slate-800 border-b border-slate-700">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="h-8 w-8 text-amber-500" />
            <h1 className="text-2xl font-bold text-white">Veteran Support Hub</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-slate-300">Welcome, {user?.name}</span>
            <Button variant="outline" size="sm" className="border-slate-600 text-slate-300" onClick={handleLogout}>
              Logout
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-8">
        {/* Near You Section */}
        {nearbyResources.length > 0 && (
          <Card className="bg-gradient-to-r from-amber-900 to-amber-800 border-amber-600 mb-6">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <MapPin className="h-6 w-6 text-amber-300" />
                  <div>
                    <CardTitle className="text-white">Resources Near You</CardTitle>
                    <CardDescription className="text-amber-100">Closest veteran support in your area</CardDescription>
                  </div>
                </div>
                {locationLoading && <div className="text-amber-200 text-sm">Finding your location...</div>}
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {nearbyResources.map((resource) => (
                  <Card key={resource.id} className="bg-slate-900 border-amber-700">
                    <CardContent className="pt-4">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <h4 className="text-white font-semibold text-sm mb-1">{resource.name}</h4>
                          <Badge className="bg-amber-600 text-xs mb-2">{resource.category.replace('_', ' ')}</Badge>
                          <p className="text-slate-400 text-xs mb-2">
                            {resource.city}, {resource.state} • {resource.distance.toFixed(1)} km away
                          </p>
                        </div>
                      </div>
                      {resource.phone && (
                        <a
                          href={`tel:${resource.phone}`}
                          className="flex items-center justify-center gap-2 w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors"
                        >
                          <Phone className="h-4 w-4" />
                          Call Now: {resource.phone}
                        </a>
                      )}
                      {resource.website && (
                        <a
                          href={resource.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center gap-2 w-full bg-slate-700 hover:bg-slate-600 text-white py-2 px-4 rounded-lg mt-2 text-sm"
                        >
                          <Globe className="h-3 w-3" />
                          Visit Website
                        </a>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div className="mt-4 text-center">
                <p className="text-amber-200 text-sm">
                  📍 These resources are closest to your current location. Scroll down to search by category or use AI Navigator.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="finder" className="w-full">
          <TabsList className="grid w-full grid-cols-3 bg-slate-800">
            <TabsTrigger value="finder" className="data-[state=active]:bg-amber-600">Resource Finder</TabsTrigger>
            <TabsTrigger value="navigator" className="data-[state=active]:bg-amber-600">AI Navigator</TabsTrigger>
            <TabsTrigger value="crisis" className="data-[state=active]:bg-amber-600">Crisis Help</TabsTrigger>
          </TabsList>

          {/* Resource Finder Tab */}
          <TabsContent value="finder" className="mt-6">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white">Find Non-VA Resources</CardTitle>
                <CardDescription className="text-slate-400">Search for assistance by location and category</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-4 gap-4 mb-6">
                  <div>
                    <Label className="text-slate-300">Keywords</Label>
                    <Input
                      placeholder="housing, food, etc."
                      value={searchFilters.q}
                      onChange={(e) => setSearchFilters({ ...searchFilters, q: e.target.value })}
                      className="bg-slate-700 border-slate-600 text-white"
                    />
                  </div>
                  <div>
                    <Label className="text-slate-300">State</Label>
                    <Input
                      placeholder="WV, MD, VA"
                      value={searchFilters.state}
                      onChange={(e) => setSearchFilters({ ...searchFilters, state: e.target.value })}
                      className="bg-slate-700 border-slate-600 text-white"
                      maxLength={2}
                    />
                  </div>
                  <div>
                    <Label className="text-slate-300">ZIP Code</Label>
                    <Input
                      placeholder="26505"
                      value={searchFilters.zip}
                      onChange={(e) => setSearchFilters({ ...searchFilters, zip: e.target.value })}
                      className="bg-slate-700 border-slate-600 text-white"
                    />
                  </div>
                  <div>
                    <Label className="text-slate-300">Category</Label>
                    <Select value={searchFilters.category} onValueChange={(val) => setSearchFilters({ ...searchFilters, category: val })}>
                      <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Categories</SelectItem>
                        <SelectItem value="housing">Housing</SelectItem>
                        <SelectItem value="food">Food</SelectItem>
                        <SelectItem value="legal">Legal</SelectItem>
                        <SelectItem value="mental_health">Mental Health</SelectItem>
                        <SelectItem value="jobs">Jobs</SelectItem>
                        <SelectItem value="education">Education</SelectItem>
                        <SelectItem value="grants">Grants</SelectItem>
                        <SelectItem value="utilities">Utilities</SelectItem>
                        <SelectItem value="transportation">Transportation</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button onClick={handleSearch} disabled={searchLoading} className="bg-amber-600 hover:bg-amber-700 w-full">
                  {searchLoading ? 'Searching...' : 'Search Resources'}
                </Button>

                {/* Results */}
                <div className="mt-8 space-y-4">
                  {resources.length === 0 && !searchLoading && (
                    <div className="text-center py-8 text-slate-400">
                      <Search className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>Enter search criteria above to find resources</p>
                    </div>
                  )}

                  {resources.map((resource) => (
                    <Card key={resource.id} className="bg-slate-700 border-slate-600">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div>
                            <CardTitle className="text-white">{resource.name}</CardTitle>
                            <CardDescription className="text-slate-300 mt-2">{resource.description}</CardDescription>
                          </div>
                          <Badge className="bg-amber-600">{resource.category.replace('_', ' ')}</Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2 text-slate-300">
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-blue-400" />
                            <span>{resource.city}, {resource.state} {resource.zip}</span>
                            {resource.distance && <Badge variant="outline" className="ml-2">{resource.distance.toFixed(1)} km away</Badge>}
                          </div>
                          {resource.phone && (
                            <div className="flex items-center gap-2">
                              <Phone className="h-4 w-4 text-green-400" />
                              <a href={`tel:${resource.phone}`} className="hover:text-amber-400">{resource.phone}</a>
                            </div>
                          )}
                          {resource.website && (
                            <div className="flex items-center gap-2">
                              <Globe className="h-4 w-4 text-purple-400" />
                              <a href={resource.website} target="_blank" rel="noopener noreferrer" className="hover:text-amber-400">{resource.website}</a>
                            </div>
                          )}
                          <div className="flex items-start gap-2">
                            <CheckCircle className="h-4 w-4 text-amber-400 mt-1" />
                            <span className="text-sm">{resource.eligibility}</span>
                          </div>
                          <div className="flex gap-2 mt-3">
                            {resource.tags?.map((tag) => (
                              <Badge key={tag} variant="outline" className="text-slate-400 border-slate-600">{tag}</Badge>
                            ))}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* AI Navigator Tab */}
          <TabsContent value="navigator" className="mt-6">
            <Card className="bg-slate-800 border-slate-700">
              <CardHeader>
                <CardTitle className="text-white">AI Resource Navigator</CardTitle>
                <CardDescription className="text-slate-400">Ask me anything about veteran resources</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4 mb-4 h-96 overflow-y-auto p-4 bg-slate-900 rounded-lg">
                  {messages.length === 0 && (
                    <div className="text-center py-12 text-slate-400">
                      <MessageCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>Ask me about housing, food, legal aid, mental health, or job resources</p>
                      <p className="text-sm mt-2">Example: "I need food assistance in Baltimore, MD"</p>
                    </div>
                  )}

                  {messages.map((msg, idx) => (
                    <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-xl p-4 rounded-lg ${
                        msg.role === 'user' 
                          ? 'bg-amber-600 text-white' 
                          : msg.isCrisis 
                          ? 'bg-red-900 text-white border-2 border-red-500'
                          : 'bg-slate-700 text-slate-100'
                      }`}>
                        <div className="whitespace-pre-wrap">{msg.content}</div>
                      </div>
                    </div>
                  ))}

                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-700 text-slate-100 p-4 rounded-lg">
                        <div className="flex gap-2">
                          <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" />
                          <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
                          <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <Input
                    placeholder="Type your question here..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleChatSend()}
                    className="bg-slate-700 border-slate-600 text-white"
                    disabled={chatLoading}
                  />
                  <Button onClick={handleChatSend} disabled={chatLoading} className="bg-amber-600 hover:bg-amber-700">
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Crisis Help Tab */}
          <TabsContent value="crisis" className="mt-6">
            <div className="space-y-6">
              <Card className="bg-red-900 border-red-700">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <PhoneCall className="h-6 w-6" />
                    988 Veterans Crisis Line
                  </CardTitle>
                  <CardDescription className="text-red-100">24/7 confidential support from caring professionals</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid md:grid-cols-3 gap-4">
                    <Card className="bg-red-950 border-red-800">
                      <CardHeader>
                        <Phone className="h-8 w-8 text-white mb-2" />
                        <CardTitle className="text-white text-lg">Call</CardTitle>
                        <CardDescription className="text-red-200">988 then press 1</CardDescription>
                      </CardHeader>
                    </Card>
                    <Card className="bg-red-950 border-red-800">
                      <CardHeader>
                        <MessageCircle className="h-8 w-8 text-white mb-2" />
                        <CardTitle className="text-white text-lg">Text</CardTitle>
                        <CardDescription className="text-red-200">838255</CardDescription>
                      </CardHeader>
                    </Card>
                    <Card className="bg-red-950 border-red-800">
                      <CardHeader>
                        <Globe className="h-8 w-8 text-white mb-2" />
                        <CardTitle className="text-white text-lg">Chat</CardTitle>
                        <CardDescription className="text-red-200">veteranscrisisline.net/chat</CardDescription>
                      </CardHeader>
                    </Card>
                  </div>
                  <Alert className="bg-red-950 border-red-800">
                    <AlertDescription className="text-red-100">
                      If you or someone you know is in crisis, please reach out now. You are not alone.
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>

              {/* Local Crisis Resources Search */}
              <Card className="bg-slate-800 border-slate-700">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <Search className="h-6 w-6 text-blue-400" />
                    Local Crisis Resources
                  </CardTitle>
                  <CardDescription className="text-slate-400">
                    Find mental health support and crisis centers in your area (Non-VA)
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid md:grid-cols-3 gap-4 mb-4">
                    <div>
                      <Label className="text-slate-300">City</Label>
                      <Input
                        placeholder="Baltimore, Charleston..."
                        value={crisisFilters.city}
                        onChange={(e) => setCrisisFilters({ ...crisisFilters, city: e.target.value })}
                        className="bg-slate-700 border-slate-600 text-white"
                      />
                    </div>
                    <div>
                      <Label className="text-slate-300">State</Label>
                      <Input
                        placeholder="WV, MD, VA"
                        value={crisisFilters.state}
                        onChange={(e) => setCrisisFilters({ ...crisisFilters, state: e.target.value })}
                        className="bg-slate-700 border-slate-600 text-white"
                        maxLength={2}
                      />
                    </div>
                    <div className="flex items-end">
                      <Button 
                        onClick={handleCrisisSearch}
                        disabled={crisisSearchLoading}
                        className="w-full bg-blue-600 hover:bg-blue-700"
                      >
                        <Search className="h-4 w-4 mr-2" />
                        {crisisSearchLoading ? 'Searching...' : 'Search Crisis Resources'}
                      </Button>
                    </div>
                  </div>

                  {/* Crisis Resources Results */}
                  <div className="space-y-3">
                    {crisisResources.length > 0 ? (
                      crisisResources.map((resource) => (
                        <Card key={resource.id} className="bg-slate-700 border-slate-600">
                          <CardContent className="pt-4">
                            <div className="flex items-start justify-between mb-2">
                              <div>
                                <h4 className="text-white font-semibold">{resource.name}</h4>
                                <p className="text-slate-300 text-sm mt-1">{resource.description}</p>
                              </div>
                              <Badge className="bg-blue-600">Crisis Support</Badge>
                            </div>
                            <div className="grid md:grid-cols-2 gap-2 mt-3 text-sm text-slate-300">
                              <div className="flex items-center gap-2">
                                <MapPin className="h-4 w-4 text-blue-400" />
                                <span>{resource.city}, {resource.state}</span>
                              </div>
                              {resource.phone && (
                                <div className="flex items-center gap-2">
                                  <Phone className="h-4 w-4 text-green-400" />
                                  <a href={`tel:${resource.phone}`} className="hover:text-amber-400 font-semibold">
                                    {resource.phone}
                                  </a>
                                </div>
                              )}
                              {resource.website && (
                                <div className="flex items-center gap-2">
                                  <Globe className="h-4 w-4 text-purple-400" />
                                  <a href={resource.website} target="_blank" rel="noopener noreferrer" className="hover:text-amber-400">
                                    Visit Website
                                  </a>
                                </div>
                              )}
                              <div className="flex items-center gap-2">
                                <CheckCircle className="h-4 w-4 text-amber-400" />
                                <span className="text-xs">{resource.cost_type.replace('_', ' ')}</span>
                              </div>
                            </div>
                            <div className="mt-3 pt-3 border-t border-slate-600">
                              <p className="text-xs text-slate-400">
                                <strong className="text-slate-300">Eligibility:</strong> {resource.eligibility}
                              </p>
                            </div>
                            {user?.role === 'veteran' && (
                              <div className="mt-3 flex gap-2">
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  className="border-slate-600 text-slate-300 hover:bg-slate-600"
                                  onClick={() => {
                                    if (resource.phone) {
                                      window.location.href = `tel:${resource.phone}`;
                                    }
                                  }}
                                >
                                  <Phone className="h-3 w-3 mr-1" />
                                  Call Now
                                </Button>
                                <Button 
                                  size="sm" 
                                  className="bg-amber-600 hover:bg-amber-700"
                                  onClick={() => {
                                    const shareText = `Crisis Resource: ${resource.name}\n${resource.description}\n📞 ${resource.phone}\n🌐 ${resource.website}`;
                                    navigator.clipboard.writeText(shareText);
                                    alert('Resource details copied! You can share this with your buddy or save for later.');
                                  }}
                                >
                                  Copy & Share
                                </Button>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ))
                    ) : (
                      <div className="text-center py-8 text-slate-400">
                        <AlertCircle className="h-10 w-10 mx-auto mb-3 opacity-50" />
                        <p>Enter a city and state above to find local crisis resources</p>
                        <p className="text-sm mt-2">Buddies can search and share these with veterans they support</p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-slate-800 border-slate-700">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <Users className="h-6 w-6 text-amber-500" />
                    Buddy System - Volunteer to Help Fellow Veterans
                  </CardTitle>
                  <CardDescription className="text-slate-400">Be the support another veteran needs</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="bg-slate-900 p-4 rounded-lg border border-amber-600">
                      <h4 className="text-amber-400 font-semibold mb-2 flex items-center gap-2">
                        <Heart className="h-5 w-5" />
                        Become a Buddy Volunteer
                      </h4>
                      <p className="text-slate-300 text-sm mb-3">
                        Sign up to provide weekly check-ins, encouragement, and peer support to a fellow veteran. 
                        Your experience can make a real difference. Commitment: 15-30 minutes per week.
                      </p>
                      <div className="grid md:grid-cols-2 gap-2 mb-3 text-sm text-slate-400">
                        <div>✓ Confidential conversations</div>
                        <div>✓ Flexible scheduling</div>
                        <div>✓ Training provided</div>
                        <div>✓ Ongoing support</div>
                      </div>
                      
                      <Dialog open={showBuddyForm} onOpenChange={setShowBuddyForm}>
                        <DialogTrigger asChild>
                          <Button className="w-full bg-amber-600 hover:bg-amber-700">
                            Sign Up to Be a Buddy
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="bg-slate-800 border-slate-700 max-w-2xl max-h-[90vh] overflow-y-auto">
                          <DialogHeader>
                            <DialogTitle className="text-white text-2xl">Buddy Volunteer Application</DialogTitle>
                            <DialogDescription className="text-slate-400">
                              Thank you for volunteering to support a fellow veteran. Please share your background and how you can help.
                            </DialogDescription>
                          </DialogHeader>
                          
                          <form onSubmit={handleBuddyVolunteerSubmit} className="space-y-6 mt-4">
                            <div>
                              <Label htmlFor="mos" className="text-slate-300 text-lg font-semibold">Military MOS / Job Specialty</Label>
                              <Input
                                id="mos"
                                placeholder="e.g., 11B Infantry, 68W Combat Medic, 0311 Rifleman"
                                value={buddyForm.mos}
                                onChange={(e) => setBuddyForm({ ...buddyForm, mos: e.target.value })}
                                className="bg-slate-700 border-slate-600 text-white mt-2"
                                required
                              />
                              <p className="text-slate-500 text-sm mt-1">Your Military Occupational Specialty or job role during service</p>
                            </div>

                            <div>
                              <Label htmlFor="availability" className="text-slate-300 text-lg font-semibold">Availability</Label>
                              <Select value={buddyForm.availability} onValueChange={(val) => setBuddyForm({ ...buddyForm, availability: val })} required>
                                <SelectTrigger className="bg-slate-700 border-slate-600 text-white mt-2">
                                  <SelectValue placeholder="Select your availability" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="weekday_mornings">Weekday Mornings</SelectItem>
                                  <SelectItem value="weekday_afternoons">Weekday Afternoons</SelectItem>
                                  <SelectItem value="weekday_evenings">Weekday Evenings</SelectItem>
                                  <SelectItem value="weekends">Weekends</SelectItem>
                                  <SelectItem value="flexible">Flexible / Any Time</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div>
                              <Label htmlFor="howCanHelp" className="text-slate-300 text-lg font-semibold">How Can You Help?</Label>
                              <Textarea
                                id="howCanHelp"
                                placeholder="Describe the specific ways you can support a fellow veteran (e.g., career advice, mental health support, navigating VA benefits, transition to civilian life, job search help, housing assistance, etc.)"
                                value={buddyForm.howCanHelp}
                                onChange={(e) => setBuddyForm({ ...buddyForm, howCanHelp: e.target.value })}
                                className="bg-slate-700 border-slate-600 text-white mt-2 min-h-32"
                                required
                              />
                              <p className="text-slate-500 text-sm mt-1">Be specific about your skills, experience, and areas of expertise</p>
                            </div>

                            <div>
                              <Label htmlFor="whyVolunteer" className="text-slate-300 text-lg font-semibold">Why Do You Want to Volunteer?</Label>
                              <Textarea
                                id="whyVolunteer"
                                placeholder="Share your motivation for becoming a buddy volunteer. What drives you to help fellow veterans?"
                                value={buddyForm.whyVolunteer}
                                onChange={(e) => setBuddyForm({ ...buddyForm, whyVolunteer: e.target.value })}
                                className="bg-slate-700 border-slate-600 text-white mt-2 min-h-32"
                                required
                              />
                              <p className="text-slate-500 text-sm mt-1">Your story helps us make better matches</p>
                            </div>

                            <div className="bg-amber-900 border border-amber-700 rounded-lg p-4">
                              <h4 className="text-amber-300 font-semibold mb-2">Commitment</h4>
                              <ul className="text-amber-100 text-sm space-y-1">
                                <li>• 15-30 minutes per week for check-ins</li>
                                <li>• Complete brief training (provided free)</li>
                                <li>• Maintain confidentiality</li>
                                <li>• Report any crisis situations to support team</li>
                              </ul>
                            </div>

                            <div className="flex gap-3">
                              <Button 
                                type="submit" 
                                disabled={buddyFormLoading}
                                className="flex-1 bg-amber-600 hover:bg-amber-700 text-lg py-6"
                              >
                                {buddyFormLoading ? 'Submitting...' : 'Submit Application'}
                              </Button>
                              <Button 
                                type="button"
                                variant="outline"
                                onClick={() => setShowBuddyForm(false)}
                                className="border-slate-600 text-slate-300"
                              >
                                Cancel
                              </Button>
                            </div>
                          </form>
                        </DialogContent>
                      </Dialog>
                    </div>
                    
                    <div className="bg-slate-900 p-4 rounded-lg">
                      <h4 className="text-slate-300 font-semibold mb-2">Need Support?</h4>
                      <p className="text-slate-400 text-sm mb-3">
                        Once you're ready, you can also request to be paired with another veteran buddy for mutual support and accountability.
                      </p>
                      <Button variant="outline" className="w-full border-slate-600 text-slate-300 hover:bg-slate-700">
                        Request a Buddy Match
                      </Button>
                    </div>
                    
                    <div className="text-center pt-2">
                      <p className="text-slate-500 text-sm">
                        <strong className="text-amber-500">Currently needed:</strong> More volunteer buddies to support our veteran community
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-slate-800 border-slate-700">
                <CardHeader>
                  <CardTitle className="text-white">Additional Crisis Resources</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-slate-300">
                  <div>
                    <strong>National Suicide Prevention Lifeline:</strong> 1-800-273-8255
                  </div>
                  <div>
                    <strong>Crisis Text Line:</strong> Text HOME to 741741
                  </div>
                  <div>
                    <strong>SAMHSA National Helpline:</strong> 1-800-662-4357 (mental health & substance abuse)
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* Footer Disclaimer */}
        <div className="mt-12 text-center">
          <Alert className="max-w-2xl mx-auto bg-slate-800 border-slate-700">
            <AlertCircle className="h-4 w-4 text-amber-500" />
            <AlertDescription className="text-slate-300">
              Veteran Support Hub is <strong>not affiliated</strong> with the U.S. Department of Veterans Affairs. Information provided is for guidance only.
            </AlertDescription>
          </Alert>
        </div>
      </div>
    </div>
  );
}
