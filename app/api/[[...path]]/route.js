import { NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { v4 as uuidv4 } from 'uuid';
import { hashPassword, comparePassword, generateToken, verifyToken, extractToken } from '@/lib/auth';
import { seedResources } from '@/lib/seed-data';
import openaiClient from '@/lib/openai-client';

const DB_NAME = process.env.DB_NAME || 'vsh_database';

// Helper: Get database
async function getDb() {
  const client = await clientPromise;
  return client.db(DB_NAME);
}

// Helper: Calculate distance using Haversine formula
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

// Helper: Authenticate request
async function authenticate(request) {
  const token = extractToken(request);
  if (!token) {
    return null;
  }
  return verifyToken(token);
}

// GET /api/ - Health check
export async function GET(request) {
  const { pathname } = new URL(request.url);
  
  // Root health check
  if (pathname === '/api/' || pathname === '/api') {
    return NextResponse.json({ 
      message: 'VSH API is running',
      version: '1.0.0'
    });
  }

  const db = await getDb();

  // GET /api/resources/search
  if (pathname === '/api/resources/search') {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q') || '';
    const state = searchParams.get('state') || '';
    const zip = searchParams.get('zip') || '';
    const category = searchParams.get('category') || '';
    const radiusKm = parseInt(searchParams.get('radius_km') || '80');
    const limit = parseInt(searchParams.get('limit') || '20');

    try {
      // Build query
      let query = { is_va_affiliated: false };
      
      if (state) {
        query.state = state.toUpperCase();
      }
      
      if (zip) {
        // Match exact or similar ZIP codes
        query.zip = { $regex: `^${zip.substring(0, 3)}` };
      }
      
      if (category && category !== 'all') {
        query.category = category;
      }
      
      // Keyword search - include city field for location-based searches
      if (q) {
        query.$or = [
          { name: { $regex: q, $options: 'i' } },
          { description: { $regex: q, $options: 'i' } },
          { city: { $regex: q, $options: 'i' } },
          { tags: { $regex: q, $options: 'i' } },
          { eligibility: { $regex: q, $options: 'i' } }
        ];
      }

      let resources = await db.collection('resources')
        .find(query)
        .limit(limit * 2) // Get more for distance filtering
        .toArray();

      // If ZIP provided, calculate distances and sort
      if (zip && resources.length > 0) {
        // Find a resource with this ZIP to get coordinates
        const referenceResource = resources.find(r => r.zip === zip) || resources[0];
        
        if (referenceResource && referenceResource.latitude && referenceResource.longitude) {
          resources = resources.map(r => {
            if (r.latitude && r.longitude) {
              const distance = calculateDistance(
                referenceResource.latitude,
                referenceResource.longitude,
                r.latitude,
                r.longitude
              );
              return { ...r, distance };
            }
            return { ...r, distance: 9999 };
          });
          
          // Filter by radius and sort by distance
          resources = resources
            .filter(r => r.distance <= radiusKm)
            .sort((a, b) => a.distance - b.distance)
            .slice(0, limit);
        }
      } else {
        resources = resources.slice(0, limit);
      }

      return NextResponse.json({
        success: true,
        count: resources.length,
        data: resources
      });
    } catch (error) {
      console.error('Search error:', error);
      return NextResponse.json(
        { success: false, error: 'Search failed' },
        { status: 500 }
      );
    }
  }

  // GET /api/resources/:id
  if (pathname.startsWith('/api/resources/') && pathname.split('/').length === 4) {
    const id = pathname.split('/')[3];
    
    try {
      const resource = await db.collection('resources').findOne({ id });
      
      if (!resource) {
        return NextResponse.json(
          { success: false, error: 'Resource not found' },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        data: resource
      });
    } catch (error) {
      return NextResponse.json(
        { success: false, error: 'Failed to fetch resource' },
        { status: 500 }
      );
    }
  }

  // GET /api/init-db - Initialize database with seed data
  if (pathname === '/api/init-db') {
    try {
      const resourcesCollection = db.collection('resources');
      
      // Check if already initialized
      const count = await resourcesCollection.countDocuments();
      if (count > 0) {
        return NextResponse.json({
          success: true,
          message: 'Database already initialized',
          count
        });
      }

      // Add IDs and timestamps to seed data
      const resourcesWithIds = seedResources.map(r => ({
        ...r,
        id: uuidv4(),
        verified_by: 'system',
        verified_at: new Date(),
        created_at: new Date(),
        updated_at: new Date()
      }));

      await resourcesCollection.insertMany(resourcesWithIds);
      
      // Create indexes
      await resourcesCollection.createIndex({ state: 1, category: 1 });
      await resourcesCollection.createIndex({ zip: 1 });
      await resourcesCollection.createIndex({ tags: 1 });
      await resourcesCollection.createIndex({ name: 'text', description: 'text' });

      return NextResponse.json({
        success: true,
        message: 'Database initialized successfully',
        count: resourcesWithIds.length
      });
    } catch (error) {
      console.error('Init error:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to initialize database' },
        { status: 500 }
      );
    }
  }

  // GET /api/expand-db - Add more resources from additional states
  if (pathname === '/api/expand-db') {
    try {
      const { additionalResources } = await import('@/lib/additional-seed-data');
      const resourcesCollection = db.collection('resources');
      
      // Add IDs and timestamps to additional resources
      const resourcesWithIds = additionalResources.map(r => ({
        ...r,
        id: uuidv4(),
        verified_by: 'system',
        verified_at: new Date(),
        created_at: new Date(),
        updated_at: new Date()
      }));

      await resourcesCollection.insertMany(resourcesWithIds);
      
      const totalCount = await resourcesCollection.countDocuments();

      return NextResponse.json({
        success: true,
        message: 'Database expanded with nationwide resources',
        added: resourcesWithIds.length,
        totalCount
      });
    } catch (error) {
      console.error('Expand error:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to expand database' },
        { status: 500 }
      );
    }
  }

  // GET /api/add-northeast - Add Northeast US resources
  if (pathname === '/api/add-northeast') {
    try {
      const { northeastResources } = await import('@/lib/northeast-seed-data');
      const resourcesCollection = db.collection('resources');
      
      // Add IDs and timestamps to northeast resources
      const resourcesWithIds = northeastResources.map(r => ({
        ...r,
        id: uuidv4(),
        verified_by: 'system',
        verified_at: new Date(),
        created_at: new Date(),
        updated_at: new Date()
      }));

      await resourcesCollection.insertMany(resourcesWithIds);
      
      const totalCount = await resourcesCollection.countDocuments();

      return NextResponse.json({
        success: true,
        message: 'Northeast resources added successfully',
        added: resourcesWithIds.length,
        totalCount,
        states: ['MA', 'NJ', 'CT', 'RI', 'NH', 'VT', 'ME']
      });
    } catch (error) {
      console.error('Northeast add error:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to add northeast resources' },
        { status: 500 }
      );
    }
  }

  // GET /api/add-all-states - Add resources from all remaining US states
  if (pathname === '/api/add-all-states') {
    try {
      const { nationwideResources } = await import('@/lib/nationwide-seed-data');
      const resourcesCollection = db.collection('resources');
      
      // Add IDs and timestamps to nationwide resources
      const resourcesWithIds = nationwideResources.map(r => ({
        ...r,
        id: uuidv4(),
        verified_by: 'system',
        verified_at: new Date(),
        created_at: new Date(),
        updated_at: new Date()
      }));

      await resourcesCollection.insertMany(resourcesWithIds);
      
      const totalCount = await resourcesCollection.countDocuments();

      return NextResponse.json({
        success: true,
        message: 'All 50 states now covered!',
        added: resourcesWithIds.length,
        totalCount,
        newStates: ['AL', 'AK', 'AR', 'CO', 'DE', 'HI', 'ID', 'IN', 'IA', 'KS', 'KY', 'LA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NM', 'NC', 'ND', 'OK', 'OR', 'SC', 'SD', 'TN', 'UT', 'WI', 'WY']
      });
    } catch (error) {
      console.error('Nationwide add error:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to add nationwide resources' },
        { status: 500 }
      );
    }
  }

  // GET /api/auth/me - Get current user
  if (pathname === '/api/auth/me') {
    const user = await authenticate(request);
    
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Not authenticated' },
        { status: 401 }
      );
    }

    try {
      const dbUser = await db.collection('users').findOne({ id: user.userId });
      
      if (!dbUser) {
        return NextResponse.json(
          { success: false, error: 'User not found' },
          { status: 404 }
        );
      }

      // Remove password from response
      const { password, ...userWithoutPassword } = dbUser;
      
      return NextResponse.json({
        success: true,
        data: userWithoutPassword
      });
    } catch (error) {
      return NextResponse.json(
        { success: false, error: 'Failed to fetch user' },
        { status: 500 }
      );
    }
  }

  return NextResponse.json(
    { error: 'Not found' },
    { status: 404 }
  );
}

// POST routes
export async function POST(request) {
  const { pathname } = new URL(request.url);
  const db = await getDb();

  // POST /api/auth/signup
  if (pathname === '/api/auth/signup') {
    try {
      const body = await request.json();
      const { email, password, name, role = 'veteran' } = body;

      if (!email || !password || !name) {
        return NextResponse.json(
          { success: false, error: 'Email, password, and name are required' },
          { status: 400 }
        );
      }

      // Check if user exists
      const existingUser = await db.collection('users').findOne({ email });
      if (existingUser) {
        return NextResponse.json(
          { success: false, error: 'Email already registered' },
          { status: 400 }
        );
      }

      // Create user
      const hashedPassword = await hashPassword(password);
      const userId = uuidv4();
      
      const newUser = {
        id: userId,
        email,
        password: hashedPassword,
        name,
        role,
        created_at: new Date(),
        updated_at: new Date()
      };

      await db.collection('users').insertOne(newUser);

      // Generate token
      const token = generateToken(userId, email, role);

      return NextResponse.json({
        success: true,
        data: {
          token,
          user: {
            id: userId,
            email,
            name,
            role
          }
        }
      });
    } catch (error) {
      console.error('Signup error:', error);
      return NextResponse.json(
        { success: false, error: 'Signup failed' },
        { status: 500 }
      );
    }
  }

  // POST /api/auth/login
  if (pathname === '/api/auth/login') {
    try {
      const body = await request.json();
      const { email, password } = body;

      if (!email || !password) {
        return NextResponse.json(
          { success: false, error: 'Email and password are required' },
          { status: 400 }
        );
      }

      // Find user
      const user = await db.collection('users').findOne({ email });
      if (!user) {
        return NextResponse.json(
          { success: false, error: 'Invalid credentials' },
          { status: 401 }
        );
      }

      // Verify password
      const isValid = await comparePassword(password, user.password);
      if (!isValid) {
        return NextResponse.json(
          { success: false, error: 'Invalid credentials' },
          { status: 401 }
        );
      }

      // Generate token
      const token = generateToken(user.id, user.email, user.role);

      return NextResponse.json({
        success: true,
        data: {
          token,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role
          }
        }
      });
    } catch (error) {
      console.error('Login error:', error);
      return NextResponse.json(
        { success: false, error: 'Login failed' },
        { status: 500 }
      );
    }
  }

  // POST /api/chat - AI Navigator
  if (pathname === '/api/chat') {
    try {
      const body = await request.json();
      const { message, conversationHistory = [] } = body;

      if (!message) {
        return NextResponse.json(
          { success: false, error: 'Message is required' },
          { status: 400 }
        );
      }

      // Check for crisis keywords
      const crisisKeywords = ['suicide', 'kill myself', 'end my life', 'want to die', 'self-harm', 'hurt myself'];
      const isCrisis = crisisKeywords.some(keyword => message.toLowerCase().includes(keyword));

      if (isCrisis) {
        return NextResponse.json({
          success: true,
          data: {
            message: "🚨 **CRISIS SUPPORT NEEDED** 🚨\n\nI'm concerned about your safety. Please reach out for immediate help:\n\n**988 Veterans Crisis Line**\n- Call: 988 (Press 1)\n- Text: 838255\n- Chat: veteranscrisisline.net/chat\n- **Available 24/7** - Confidential support from caring professionals who understand veterans.\n\nYou are not alone. These counselors are standing by right now to help you.\n\n---\n*Veteran Support Hub is not affiliated with the U.S. Department of Veterans Affairs. Information provided is for guidance only.*",
            isCrisis: true,
            resources: []
          }
        });
      }

      // Intelligent keyword-based parameter extraction (fallback from AI)
      let searchParams = {
        state: null,
        zip: null,
        city: null,
        category: null,
        keywords: null,
        needsMoreInfo: false,
        followUpQuestion: null
      };

      const msgLower = message.toLowerCase();

      // Extract state (2-letter codes)
      const stateMatch = message.match(/\b([A-Z]{2})\b/);
      if (stateMatch) {
        searchParams.state = stateMatch[1];
      } else {
        // Check for state names and major cities
        const locationToState = {
          // States
          'west virginia': 'WV', 'maryland': 'MD', 'virginia': 'VA', 'massachusetts': 'MA',
          'california': 'CA', 'texas': 'TX', 'florida': 'FL', 'new york': 'NY',
          'pennsylvania': 'PA', 'illinois': 'IL', 'ohio': 'OH', 'georgia': 'GA',
          'washington': 'WA', 'arizona': 'AZ', 'new jersey': 'NJ', 'connecticut': 'CT',
          'rhode island': 'RI', 'new hampshire': 'NH', 'vermont': 'VT', 'maine': 'ME',
          // MD Cities
          'baltimore': 'MD', 'annapolis': 'MD', 'rockville': 'MD', 'bethesda': 'MD',
          'frederick': 'MD', 'hagerstown': 'MD',
          // VA Cities
          'richmond': 'VA', 'alexandria': 'VA', 'arlington': 'VA', 'norfolk': 'VA',
          'virginia beach': 'VA', 'charlottesville': 'VA', 'roanoke': 'VA', 'fairfax': 'VA',
          // WV Cities
          'charleston': 'WV', 'morgantown': 'WV', 'huntington': 'WV', 'parkersburg': 'WV',
          'wheeling': 'WV',
          // MA Cities
          'boston': 'MA', 'cambridge': 'MA', 'worcester': 'MA', 'springfield': 'MA',
          // CA Cities
          'los angeles': 'CA', 'san francisco': 'CA', 'san diego': 'CA', 'oakland': 'CA',
          'sacramento': 'CA',
          // TX Cities
          'houston': 'TX', 'dallas': 'TX', 'austin': 'TX', 'san antonio': 'TX',
          // NY Cities
          'new york city': 'NY', 'buffalo': 'NY', 'rochester': 'NY', 'albany': 'NY',
          'brooklyn': 'NY', 'queens': 'NY', 'bronx': 'NY', 'manhattan': 'NY',
          // FL Cities
          'miami': 'FL', 'tampa': 'FL', 'orlando': 'FL', 'jacksonville': 'FL',
          // PA Cities
          'philadelphia': 'PA', 'pittsburgh': 'PA',
          // IL Cities
          'chicago': 'IL',
          // OH Cities
          'columbus': 'OH', 'cleveland': 'OH',
          // GA Cities
          'atlanta': 'GA',
          // WA Cities
          'seattle': 'WA', 'spokane': 'WA',
          // AZ Cities
          'phoenix': 'AZ', 'tucson': 'AZ',
          // NJ Cities
          'newark': 'NJ', 'jersey city': 'NJ',
          // CT Cities
          'hartford': 'CT', 'new haven': 'CT',
          // RI Cities
          'providence': 'RI',
          // NH Cities
          'manchester': 'NH', 'concord': 'NH',
          // VT Cities
          'burlington': 'VT',
          // ME Cities
          'portland': 'ME', 'bangor': 'ME',
          // AL Cities
          'birmingham': 'AL', 'mobile': 'AL',
          // AK Cities
          'anchorage': 'AK', 'fairbanks': 'AK',
          // AR Cities
          'little rock': 'AR',
          // CO Cities
          'denver': 'CO', 'colorado springs': 'CO',
          // DE Cities
          'wilmington': 'DE',
          // HI Cities
          'honolulu': 'HI',
          // ID Cities
          'boise': 'ID',
          // IN Cities
          'indianapolis': 'IN', 'fort wayne': 'IN',
          // IA Cities
          'des moines': 'IA',
          // KS Cities
          'wichita': 'KS',
          // KY Cities
          'louisville': 'KY',
          // LA Cities
          'new orleans': 'LA', 'baton rouge': 'LA',
          // MI Cities
          'detroit': 'MI', 'grand rapids': 'MI',
          // MN Cities
          'minneapolis': 'MN', 'st. paul': 'MN', 'st paul': 'MN',
          // MS Cities
          'jackson': 'MS',
          // MO Cities
          'kansas city': 'MO', 'st. louis': 'MO', 'st louis': 'MO',
          // MT Cities
          'billings': 'MT',
          // NE Cities
          'omaha': 'NE',
          // NV Cities
          'las vegas': 'NV', 'reno': 'NV',
          // NM Cities
          'albuquerque': 'NM',
          // NC Cities
          'charlotte': 'NC', 'raleigh': 'NC',
          // ND Cities
          'fargo': 'ND',
          // OK Cities
          'oklahoma city': 'OK', 'tulsa': 'OK',
          // OR Cities
          'portland': 'OR', 'eugene': 'OR',
          // SC Cities
          'columbia': 'SC',
          // SD Cities
          'sioux falls': 'SD',
          // TN Cities
          'nashville': 'TN', 'memphis': 'TN',
          // UT Cities
          'salt lake city': 'UT',
          // WI Cities
          'milwaukee': 'WI', 'madison': 'WI',
          // WY Cities
          'cheyenne': 'WY'
        };
        for (const [name, code] of Object.entries(locationToState)) {
          if (msgLower.includes(name)) {
            searchParams.state = code;
            // Also extract the city name for keyword search (only if it's a city, not a state)
            const isState = ['west virginia', 'maryland', 'virginia', 'massachusetts', 'california', 'texas', 'florida', 'new york',
                            'pennsylvania', 'illinois', 'ohio', 'georgia', 'washington', 'arizona', 'new jersey', 'connecticut',
                            'rhode island', 'new hampshire', 'vermont', 'maine', 'alabama', 'alaska', 'arkansas', 'colorado',
                            'delaware', 'hawaii', 'idaho', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'michigan',
                            'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska', 'nevada', 'new mexico', 'north carolina',
                            'north dakota', 'oklahoma', 'oregon', 'south carolina', 'south dakota', 'tennessee', 'utah', 'wisconsin', 'wyoming'].includes(name);
            if (!isState) {
              searchParams.city = name; // Store city separately
            }
            break;
          }
        }
      }

      // Extract ZIP code
      const zipMatch = message.match(/\b(\d{5})\b/);
      if (zipMatch) {
        searchParams.zip = zipMatch[1];
      }

      // Extract category
      const categoryKeywords = {
        'housing': ['housing', 'rent', 'apartment', 'homeless', 'shelter', 'eviction'],
        'food': ['food', 'meal', 'hungry', 'pantry', 'grocery', 'groceries'],
        'legal': ['legal', 'lawyer', 'attorney', 'court', 'law'],
        'mental_health': ['mental', 'therapy', 'counseling', 'depression', 'anxiety', 'ptsd', 'therapist'],
        'jobs': ['job', 'employment', 'work', 'career', 'hire', 'hiring'],
        'education': ['education', 'school', 'college', 'tuition', 'class'],
        'grants': ['grant', 'money', 'financial', 'emergency fund'],
        'utilities': ['utility', 'electric', 'gas', 'water', 'bill'],
        'transportation': ['transport', 'ride', 'car', 'bus', 'travel']
      };

      for (const [category, keywords] of Object.entries(categoryKeywords)) {
        if (keywords.some(keyword => msgLower.includes(keyword))) {
          searchParams.category = category;
          break;
        }
      }

      // Extract general keywords
      const importantWords = message.split(/\s+/).filter(word => 
        word.length > 3 && 
        !['need', 'help', 'find', 'looking', 'want', 'have', 'that', 'this', 'with', 'from'].includes(word.toLowerCase())
      );
      if (importantWords.length > 0) {
        searchParams.keywords = importantWords.join(' ');
      }

      // If we need more info, ask follow-up
      if (searchParams.needsMoreInfo) {
        const followUp = searchParams.followUpQuestion || 
          "To help you find the best resources, could you please share:\n- What state or ZIP code are you in?\n- What type of assistance do you need? (housing, food, legal, mental health, jobs, etc.)";
        
        return NextResponse.json({
          success: true,
          data: {
            message: followUp + "\n\n---\n*Veteran Support Hub is not affiliated with the U.S. Department of Veterans Affairs. Information provided is for guidance only.*",
            needsMoreInfo: true,
            resources: []
          }
        });
      }

      // Search database - prioritize city if mentioned, then state
      let query = { is_va_affiliated: false };
      
      if (searchParams.state) {
        query.state = searchParams.state.toUpperCase();
      }
      
      // If city is specified, filter by that specific city
      if (searchParams.city) {
        query.city = { $regex: searchParams.city, $options: 'i' };
      }
      
      // Note: ZIP filter is intentionally not used in chat to get broader results
      // Users can use the Resource Finder tab for precise ZIP-based distance searches
      
      if (searchParams.category && searchParams.category !== 'all') {
        query.category = searchParams.category;
      }

      const resources = await db.collection('resources')
        .find(query)
        .limit(10)
        .toArray();

      // Log query for analytics
      await db.collection('user_queries').insertOne({
        id: uuidv4(),
        raw_query: message,
        normalized_state: searchParams.state || null,
        normalized_zip: searchParams.zip || null,
        normalized_category: searchParams.category || null,
        results_count: resources.length,
        created_at: new Date()
      });

      // Generate AI response with results
      let responseMessage = '';
      
      if (resources.length === 0) {
        responseMessage = `I couldn't find any resources matching your criteria${searchParams.state ? ` in ${searchParams.state}` : ''}. \n\nTry:\n- Expanding your search to nearby states\n- Changing the category or broadening your keywords\n- Calling 211 for local assistance referrals`;
      } else {
        const categoryName = searchParams.category ? searchParams.category.replace('_', ' ') : 'assistance';
        responseMessage = `I found **${resources.length}** non-VA ${categoryName} resource${resources.length > 1 ? 's' : ''} for you:\n\n`;
        
        resources.forEach((r, idx) => {
          responseMessage += `**${idx + 1}. ${r.name}**\n`;
          responseMessage += `${r.description}\n`;
          responseMessage += `📍 ${r.city}, ${r.state} ${r.zip}\n`;
          responseMessage += `📞 ${r.phone || 'N/A'}\n`;
          responseMessage += `🌐 ${r.website || 'N/A'}\n`;
          responseMessage += `✅ ${r.eligibility}\n`;
          if (r.distance) {
            responseMessage += `📏 ${r.distance.toFixed(1)} km away\n`;
          }
          responseMessage += `\n`;
        });
      }

      responseMessage += '\n---\n*Veteran Support Hub is **not affiliated** with the U.S. Department of Veterans Affairs. Information provided is for guidance only.*';

      return NextResponse.json({
        success: true,
        data: {
          message: responseMessage,
          resources,
          searchParams
        }
      });
    } catch (error) {
      console.error('Chat error:', error);
      return NextResponse.json(
        { success: false, error: 'Chat failed: ' + error.message },
        { status: 500 }
      );
    }
  }

  // POST /api/resources - Create resource (admin only)
  if (pathname === '/api/resources') {
    const user = await authenticate(request);
    
    if (!user || user.role !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 403 }
      );
    }

    try {
      const body = await request.json();
      
      const newResource = {
        id: uuidv4(),
        ...body,
        verified_by: user.email,
        verified_at: new Date(),
        created_at: new Date(),
        updated_at: new Date()
      };

      await db.collection('resources').insertOne(newResource);

      return NextResponse.json({
        success: true,
        data: newResource
      });
    } catch (error) {
      return NextResponse.json(
        { success: false, error: 'Failed to create resource' },
        { status: 500 }
      );
    }
  }

  // POST /api/queries/log
  if (pathname === '/api/queries/log') {
    try {
      const body = await request.json();
      
      const newQuery = {
        id: uuidv4(),
        ...body,
        created_at: new Date()
      };

      await db.collection('user_queries').insertOne(newQuery);

      return NextResponse.json({
        success: true,
        data: newQuery
      });
    } catch (error) {
      return NextResponse.json(
        { success: false, error: 'Failed to log query' },
        { status: 500 }
      );
    }
  }

  // POST /api/buddy/volunteer - Submit buddy volunteer application
  if (pathname === '/api/buddy/volunteer') {
    const user = await authenticate(request);
    
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Not authenticated' },
        { status: 401 }
      );
    }

    try {
      const body = await request.json();
      const { mos, howCanHelp, whyVolunteer, availability } = body;

      if (!mos || !howCanHelp || !whyVolunteer || !availability) {
        return NextResponse.json(
          { success: false, error: 'All fields are required' },
          { status: 400 }
        );
      }

      const buddyApplication = {
        id: uuidv4(),
        user_id: user.userId,
        user_email: user.email,
        mos,
        how_can_help: howCanHelp,
        why_volunteer: whyVolunteer,
        availability,
        status: 'pending', // pending, approved, matched
        matched_with: null,
        created_at: new Date(),
        updated_at: new Date()
      };

      await db.collection('buddy_volunteers').insertOne(buddyApplication);

      return NextResponse.json({
        success: true,
        message: 'Buddy volunteer application submitted successfully',
        data: buddyApplication
      });
    } catch (error) {
      console.error('Buddy volunteer error:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to submit application' },
        { status: 500 }
      );
    }
  }

  return NextResponse.json(
    { error: 'Not found' },
    { status: 404 }
  );
}

// PUT /api/resources/:id - Update resource (admin only)
export async function PUT(request) {
  const { pathname } = new URL(request.url);
  
  if (pathname.startsWith('/api/resources/')) {
    const user = await authenticate(request);
    
    if (!user || user.role !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 403 }
      );
    }

    const id = pathname.split('/')[3];
    const db = await getDb();

    try {
      const body = await request.json();
      const { _id, id: resourceId, created_at, ...updateData } = body;
      
      updateData.updated_at = new Date();

      const result = await db.collection('resources').updateOne(
        { id },
        { $set: updateData }
      );

      if (result.matchedCount === 0) {
        return NextResponse.json(
          { success: false, error: 'Resource not found' },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Resource updated successfully'
      });
    } catch (error) {
      return NextResponse.json(
        { success: false, error: 'Failed to update resource' },
        { status: 500 }
      );
    }
  }

  return NextResponse.json(
    { error: 'Not found' },
    { status: 404 }
  );
}

// DELETE /api/resources/:id - Delete resource (admin only)
export async function DELETE(request) {
  const { pathname } = new URL(request.url);
  
  if (pathname.startsWith('/api/resources/')) {
    const user = await authenticate(request);
    
    if (!user || user.role !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 403 }
      );
    }

    const id = pathname.split('/')[3];
    const db = await getDb();

    try {
      const result = await db.collection('resources').deleteOne({ id });

      if (result.deletedCount === 0) {
        return NextResponse.json(
          { success: false, error: 'Resource not found' },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Resource deleted successfully'
      });
    } catch (error) {
      return NextResponse.json(
        { success: false, error: 'Failed to delete resource' },
        { status: 500 }
      );
    }
  }

  return NextResponse.json(
    { error: 'Not found' },
    { status: 404 }
  );
}
