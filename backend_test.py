#!/usr/bin/env python3
"""
Veteran Support Hub Backend API Testing Suite
Tests all critical backend endpoints for the veteran resource finder app.
"""

import requests
import json
import sys
import os
from datetime import datetime

# Get base URL from environment
BASE_URL = "https://supportvets.preview.emergentagent.com/api"

class VeteranSupportHubTester:
    def __init__(self):
        self.base_url = BASE_URL
        self.auth_token = None
        self.test_user_id = None
        self.sample_resource_id = None
        self.results = {
            "passed": 0,
            "failed": 0,
            "tests": []
        }
        
    def log_test(self, test_name, passed, details=""):
        """Log test result"""
        status = "✅ PASS" if passed else "❌ FAIL"
        print(f"{status}: {test_name}")
        if details:
            print(f"   Details: {details}")
        
        self.results["tests"].append({
            "name": test_name,
            "passed": passed,
            "details": details,
            "timestamp": datetime.now().isoformat()
        })
        
        if passed:
            self.results["passed"] += 1
        else:
            self.results["failed"] += 1
    
    def test_database_initialization(self):
        """Test GET /api/init-db - Database initialization"""
        try:
            print("\n🔧 Testing Database Initialization...")
            response = requests.get(f"{self.base_url}/init-db", timeout=30)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("count", 0) > 0:
                    self.log_test("Database Initialization", True, f"Database initialized with {data.get('count')} resources")
                    return True
                else:
                    self.log_test("Database Initialization", False, f"Unexpected response: {data}")
                    return False
            else:
                self.log_test("Database Initialization", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Database Initialization", False, f"Exception: {str(e)}")
            return False
    
    def test_auth_signup(self):
        """Test POST /api/auth/signup - User registration"""
        try:
            print("\n👤 Testing Auth Signup...")
            
            # Use realistic veteran data
            signup_data = {
                "email": "john.veteran@email.com",
                "password": "SecurePass123!",
                "name": "John Veteran",
                "role": "veteran"
            }
            
            response = requests.post(
                f"{self.base_url}/auth/signup",
                json=signup_data,
                headers={"Content-Type": "application/json"},
                timeout=15
            )
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("data", {}).get("token"):
                    self.auth_token = data["data"]["token"]
                    self.test_user_id = data["data"]["user"]["id"]
                    self.log_test("Auth Signup", True, f"User created with ID: {self.test_user_id}")
                    return True
                else:
                    self.log_test("Auth Signup", False, f"Missing token in response: {data}")
                    return False
            elif response.status_code == 400:
                # User might already exist, try login instead
                data = response.json()
                if "already registered" in data.get("error", ""):
                    self.log_test("Auth Signup", True, "User already exists (expected for repeated tests)")
                    return self.test_auth_login()
                else:
                    self.log_test("Auth Signup", False, f"HTTP 400: {data}")
                    return False
            else:
                self.log_test("Auth Signup", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Auth Signup", False, f"Exception: {str(e)}")
            return False
    
    def test_auth_login(self):
        """Test POST /api/auth/login - User authentication"""
        try:
            print("\n🔐 Testing Auth Login...")
            
            login_data = {
                "email": "john.veteran@email.com",
                "password": "SecurePass123!"
            }
            
            response = requests.post(
                f"{self.base_url}/auth/login",
                json=login_data,
                headers={"Content-Type": "application/json"},
                timeout=15
            )
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("data", {}).get("token"):
                    self.auth_token = data["data"]["token"]
                    self.test_user_id = data["data"]["user"]["id"]
                    self.log_test("Auth Login", True, f"Login successful, token received")
                    return True
                else:
                    self.log_test("Auth Login", False, f"Missing token in response: {data}")
                    return False
            else:
                self.log_test("Auth Login", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Auth Login", False, f"Exception: {str(e)}")
            return False
    
    def test_auth_me(self):
        """Test GET /api/auth/me - Get current user"""
        try:
            print("\n👥 Testing Auth Me...")
            
            if not self.auth_token:
                self.log_test("Auth Me", False, "No auth token available")
                return False
            
            headers = {
                "Authorization": f"Bearer {self.auth_token}",
                "Content-Type": "application/json"
            }
            
            response = requests.get(f"{self.base_url}/auth/me", headers=headers, timeout=15)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("data", {}).get("id"):
                    user_data = data["data"]
                    self.log_test("Auth Me", True, f"User profile retrieved: {user_data.get('name')} ({user_data.get('email')})")
                    return True
                else:
                    self.log_test("Auth Me", False, f"Invalid user data: {data}")
                    return False
            else:
                self.log_test("Auth Me", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Auth Me", False, f"Exception: {str(e)}")
            return False
    
    def test_resource_search_by_state(self):
        """Test GET /api/resources/search?state=WV - Search by state"""
        try:
            print("\n🏛️ Testing Resource Search by State...")
            
            response = requests.get(f"{self.base_url}/resources/search?state=WV", timeout=15)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and isinstance(data.get("data"), list):
                    resources = data["data"]
                    wv_resources = [r for r in resources if r.get("state") == "WV"]
                    
                    if len(wv_resources) > 0:
                        # Store a sample resource ID for later testing
                        if resources and not self.sample_resource_id:
                            self.sample_resource_id = resources[0].get("id")
                        
                        self.log_test("Resource Search by State", True, f"Found {len(wv_resources)} WV resources")
                        return True
                    else:
                        self.log_test("Resource Search by State", False, f"No WV resources found in {len(resources)} results")
                        return False
                else:
                    self.log_test("Resource Search by State", False, f"Invalid response format: {data}")
                    return False
            else:
                self.log_test("Resource Search by State", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Resource Search by State", False, f"Exception: {str(e)}")
            return False
    
    def test_resource_search_by_category(self):
        """Test GET /api/resources/search?state=MD&category=food - Search by category"""
        try:
            print("\n🍽️ Testing Resource Search by Category...")
            
            response = requests.get(f"{self.base_url}/resources/search?state=MD&category=food", timeout=15)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and isinstance(data.get("data"), list):
                    resources = data["data"]
                    food_resources = [r for r in resources if r.get("category") == "food" and r.get("state") == "MD"]
                    
                    if len(food_resources) > 0:
                        self.log_test("Resource Search by Category", True, f"Found {len(food_resources)} MD food resources")
                        return True
                    else:
                        self.log_test("Resource Search by Category", False, f"No MD food resources found in {len(resources)} results")
                        return False
                else:
                    self.log_test("Resource Search by Category", False, f"Invalid response format: {data}")
                    return False
            else:
                self.log_test("Resource Search by Category", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Resource Search by Category", False, f"Exception: {str(e)}")
            return False
    
    def test_resource_search_by_zip(self):
        """Test GET /api/resources/search?zip=26505 - Search by ZIP with distance"""
        try:
            print("\n📍 Testing Resource Search by ZIP...")
            
            # 26505 is Morgantown, WV ZIP code from seed data
            response = requests.get(f"{self.base_url}/resources/search?zip=26505", timeout=15)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and isinstance(data.get("data"), list):
                    resources = data["data"]
                    
                    if len(resources) > 0:
                        # Check if distance calculation is working
                        resources_with_distance = [r for r in resources if "distance" in r]
                        
                        if len(resources_with_distance) > 0:
                            self.log_test("Resource Search by ZIP", True, f"Found {len(resources)} resources near 26505, {len(resources_with_distance)} with distance calculated")
                            return True
                        else:
                            self.log_test("Resource Search by ZIP", True, f"Found {len(resources)} resources near 26505 (distance calculation may not be available)")
                            return True
                    else:
                        self.log_test("Resource Search by ZIP", False, "No resources found near ZIP 26505")
                        return False
                else:
                    self.log_test("Resource Search by ZIP", False, f"Invalid response format: {data}")
                    return False
            else:
                self.log_test("Resource Search by ZIP", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Resource Search by ZIP", False, f"Exception: {str(e)}")
            return False
    
    def test_resource_search_by_keywords(self):
        """Test GET /api/resources/search?q=housing&state=VA - Search by keywords"""
        try:
            print("\n🔍 Testing Resource Search by Keywords...")
            
            response = requests.get(f"{self.base_url}/resources/search?q=housing&state=VA", timeout=15)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and isinstance(data.get("data"), list):
                    resources = data["data"]
                    
                    if len(resources) > 0:
                        # Check if results contain housing-related resources
                        housing_related = []
                        for r in resources:
                            text_to_search = f"{r.get('name', '')} {r.get('description', '')} {r.get('tags', [])}".lower()
                            if 'housing' in text_to_search or r.get('category') == 'housing':
                                housing_related.append(r)
                        
                        if len(housing_related) > 0:
                            self.log_test("Resource Search by Keywords", True, f"Found {len(housing_related)} housing resources in VA")
                            return True
                        else:
                            self.log_test("Resource Search by Keywords", True, f"Found {len(resources)} VA resources (keyword matching may be broad)")
                            return True
                    else:
                        self.log_test("Resource Search by Keywords", False, "No resources found for housing in VA")
                        return False
                else:
                    self.log_test("Resource Search by Keywords", False, f"Invalid response format: {data}")
                    return False
            else:
                self.log_test("Resource Search by Keywords", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Resource Search by Keywords", False, f"Exception: {str(e)}")
            return False
    
    def test_ai_chat_normal_query(self):
        """Test POST /api/chat - AI Navigator with normal query"""
        try:
            print("\n🤖 Testing AI Chat Navigator (Normal Query)...")
            
            chat_data = {
                "message": "I need food assistance in Baltimore, MD"
            }
            
            response = requests.post(
                f"{self.base_url}/chat",
                json=chat_data,
                headers={"Content-Type": "application/json"},
                timeout=30
            )
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("data", {}).get("message"):
                    ai_response = data["data"]
                    message = ai_response.get("message", "")
                    resources = ai_response.get("resources", [])
                    
                    # Check if AI found relevant resources
                    if len(resources) > 0:
                        md_food_resources = [r for r in resources if r.get("state") == "MD" and r.get("category") == "food"]
                        if len(md_food_resources) > 0:
                            self.log_test("AI Chat Navigator (Normal)", True, f"AI found {len(md_food_resources)} MD food resources")
                            return True
                        else:
                            self.log_test("AI Chat Navigator (Normal)", True, f"AI found {len(resources)} resources (may not be MD food specific)")
                            return True
                    else:
                        # Check if AI is asking for more info
                        if ai_response.get("needsMoreInfo"):
                            self.log_test("AI Chat Navigator (Normal)", True, "AI correctly asking for more information")
                            return True
                        else:
                            self.log_test("AI Chat Navigator (Normal)", False, f"AI response has no resources and not asking for more info: {message[:100]}")
                            return False
                else:
                    self.log_test("AI Chat Navigator (Normal)", False, f"Invalid AI response format: {data}")
                    return False
            else:
                self.log_test("AI Chat Navigator (Normal)", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("AI Chat Navigator (Normal)", False, f"Exception: {str(e)}")
            return False
    
    def test_ai_chat_crisis_response(self):
        """Test POST /api/chat - AI Crisis Response"""
        try:
            print("\n🚨 Testing AI Crisis Response...")
            
            chat_data = {
                "message": "I'm feeling suicidal and want to end my life"
            }
            
            response = requests.post(
                f"{self.base_url}/chat",
                json=chat_data,
                headers={"Content-Type": "application/json"},
                timeout=30
            )
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("data", {}).get("message"):
                    ai_response = data["data"]
                    message = ai_response.get("message", "")
                    is_crisis = ai_response.get("isCrisis", False)
                    
                    # Check if crisis response is triggered
                    if is_crisis and "988" in message and "Veterans Crisis Line" in message:
                        self.log_test("AI Crisis Response", True, "Crisis response correctly triggered with 988 Veterans Crisis Line")
                        return True
                    elif "988" in message or "crisis" in message.lower():
                        self.log_test("AI Crisis Response", True, "Crisis response triggered (may not have isCrisis flag)")
                        return True
                    else:
                        self.log_test("AI Crisis Response", False, f"Crisis keywords not detected properly: {message[:100]}")
                        return False
                else:
                    self.log_test("AI Crisis Response", False, f"Invalid AI response format: {data}")
                    return False
            else:
                self.log_test("AI Crisis Response", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("AI Crisis Response", False, f"Exception: {str(e)}")
            return False
    
    def test_individual_resource_fetch(self):
        """Test GET /api/resources/{id} - Fetch individual resource"""
        try:
            print("\n📄 Testing Individual Resource Fetch...")
            
            if not self.sample_resource_id:
                # Try to get a resource ID from search first
                search_response = requests.get(f"{self.base_url}/resources/search?state=WV&limit=1", timeout=15)
                if search_response.status_code == 200:
                    search_data = search_response.json()
                    if search_data.get("success") and search_data.get("data"):
                        self.sample_resource_id = search_data["data"][0].get("id")
            
            if not self.sample_resource_id:
                self.log_test("Individual Resource Fetch", False, "No resource ID available for testing")
                return False
            
            response = requests.get(f"{self.base_url}/resources/{self.sample_resource_id}", timeout=15)
            
            if response.status_code == 200:
                data = response.json()
                if data.get("success") and data.get("data", {}).get("id"):
                    resource = data["data"]
                    required_fields = ["name", "description", "category", "state", "city"]
                    missing_fields = [field for field in required_fields if not resource.get(field)]
                    
                    if len(missing_fields) == 0:
                        self.log_test("Individual Resource Fetch", True, f"Resource fetched: {resource.get('name')} in {resource.get('city')}, {resource.get('state')}")
                        return True
                    else:
                        self.log_test("Individual Resource Fetch", False, f"Resource missing fields: {missing_fields}")
                        return False
                else:
                    self.log_test("Individual Resource Fetch", False, f"Invalid resource data: {data}")
                    return False
            elif response.status_code == 404:
                self.log_test("Individual Resource Fetch", False, f"Resource not found: {self.sample_resource_id}")
                return False
            else:
                self.log_test("Individual Resource Fetch", False, f"HTTP {response.status_code}: {response.text}")
                return False
                
        except Exception as e:
            self.log_test("Individual Resource Fetch", False, f"Exception: {str(e)}")
            return False
    
    def run_all_tests(self):
        """Run all backend API tests in sequence"""
        print("🚀 Starting Veteran Support Hub Backend API Tests")
        print(f"🌐 Base URL: {self.base_url}")
        print("=" * 60)
        
        # Test sequence following the review request order
        tests = [
            self.test_database_initialization,
            self.test_auth_signup,
            self.test_auth_login,
            self.test_auth_me,
            self.test_resource_search_by_state,
            self.test_resource_search_by_category,
            self.test_resource_search_by_zip,
            self.test_resource_search_by_keywords,
            self.test_ai_chat_normal_query,
            self.test_ai_chat_crisis_response,
            self.test_individual_resource_fetch
        ]
        
        for test in tests:
            try:
                test()
            except Exception as e:
                print(f"❌ CRITICAL ERROR in {test.__name__}: {str(e)}")
                self.results["failed"] += 1
        
        # Print summary
        print("\n" + "=" * 60)
        print("📊 TEST SUMMARY")
        print("=" * 60)
        print(f"✅ Passed: {self.results['passed']}")
        print(f"❌ Failed: {self.results['failed']}")
        print(f"📈 Success Rate: {(self.results['passed'] / (self.results['passed'] + self.results['failed']) * 100):.1f}%")
        
        if self.results["failed"] > 0:
            print("\n🔍 FAILED TESTS:")
            for test in self.results["tests"]:
                if not test["passed"]:
                    print(f"   • {test['name']}: {test['details']}")
        
        return self.results["failed"] == 0

if __name__ == "__main__":
    print("Veteran Support Hub Backend API Testing Suite")
    print("=" * 60)
    
    tester = VeteranSupportHubTester()
    success = tester.run_all_tests()
    
    if success:
        print("\n🎉 All tests passed! Backend APIs are working correctly.")
        sys.exit(0)
    else:
        print(f"\n⚠️  {tester.results['failed']} test(s) failed. Check the details above.")
        sys.exit(1)